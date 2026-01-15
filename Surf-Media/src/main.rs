use std::sync::Arc;
use std::net::SocketAddr;
use std::env;
use tokio::net::TcpListener;
use tracing::{info, warn, error, debug};
use tracing_subscriber::{layer::SubscriberExt, util::SubscriberInitExt};

mod api;
mod ai;
mod audio;
mod cache;
mod config;
mod error;
mod media;
mod metrics;
mod recording;
mod sfu;

use api::AuthState;
use config::Config;
use media::{MediaEngine, MediaEngineConfig};
use cache::{CacheManager, CacheConfig};
use recording::{RecordingService, RecordingConfig};

#[tokio::main]
async fn main() -> anyhow::Result<()> {
    // Install rustls crypto provider (required for TLS)
    rustls::crypto::ring::default_provider()
        .install_default()
        .expect("Failed to install rustls crypto provider");

    // Initialize logging with secure defaults
    // In production, default to warn level to avoid sensitive info in logs
    // Set RUST_LOG environment variable to override
    let is_production = env::var("NODE_ENV").map(|v| v == "production").unwrap_or(false);
    let default_filter = if is_production {
        "surf_media=warn,tower_http=warn"
    } else {
        "surf_media=info,tower_http=info"
    };

    tracing_subscriber::registry()
        .with(
            tracing_subscriber::EnvFilter::try_from_default_env()
                .unwrap_or_else(|_| default_filter.into()),
        )
        .with(tracing_subscriber::fmt::layer())
        .init();

    print_banner();

    // Load configuration
    dotenvy::dotenv().ok();
    let config = Config::from_env();

    debug!("Config: server={}:{}, redis={}:{}",
        config.server.host, config.server.port,
        config.redis.host, config.redis.port);

    // Initialize Redis cache
    let cache_config = CacheConfig::from_config(&config);
    let cache = match CacheManager::new(cache_config).await {
        Ok(cache) => {
            if cache.health_check().await.unwrap_or(false) {
                info!("Redis connected");
            }
            Some(Arc::new(cache))
        }
        Err(e) => {
            warn!("Redis unavailable: {}", e);
            None
        }
    };

    // Initialize metrics server
    let metrics_port = config.server.port + 1;
    let metrics_addr: SocketAddr = format!("{}:{}", config.server.host, metrics_port)
        .parse()
        .expect("Invalid metrics address");

    if let Err(e) = metrics::init_metrics(metrics_addr) {
        warn!("Metrics init failed: {}", e);
    }

    // Initialize media engine with cache
    let engine_config = MediaEngineConfig::from_config(&config);

    let media_engine = Arc::new(MediaEngine::with_cache(engine_config, cache.clone()));

    // Check AI service connectivity (optional)
    if !media_engine.check_ai_service().await {
        debug!("AI service not available at {}", config.services.ai_service_url);
    }

    // Initialize recording service
    // Temporary local dir is used for staging before R2 upload
    let recording_output_dir = env::var("RECORDING_OUTPUT_DIR")
        .unwrap_or_else(|_| "/tmp/surf-recordings".to_string());
    let recording_config = RecordingConfig {
        output_dir: std::path::PathBuf::from(&recording_output_dir),
        ..Default::default()
    };
    let mut recording_service = RecordingService::new(recording_config);

    // R2 storage is required
    if !recording_service.has_r2_storage() {
        error!("R2 storage not configured");
        std::process::exit(1);
    }
    info!("R2 storage ready");

    // Subscribe recording service to media events
    let recording_event_rx = media_engine.subscribe();
    if let Err(e) = recording_service.init(recording_event_rx).await {
        error!("Recording service init failed: {}", e);
        std::process::exit(1);
    }
    let recording_service = Arc::new(tokio::sync::RwLock::new(recording_service));

    // Subscribe to media events for logging
    let mut event_rx = media_engine.subscribe();
    tokio::spawn(async move {
        loop {
            match event_rx.recv().await {
                Ok(event) => {
                    debug!("Media event: {:?}", event);
                }
                Err(_) => break,
            }
        }
    });

    // Initialize auth state for middleware
    let internal_api_key = env::var("INTERNAL_API_KEY").ok();
    let auth_state = Arc::new(AuthState::new(
        config.services.backend_url.clone(),
        internal_api_key,
    ));

    if auth_state.config.internal_api_key.is_none() {
        warn!("INTERNAL_API_KEY not set");
    }

    // Create HTTP router with auth middleware
    let app = api::create_router(media_engine, recording_service, auth_state);

    // Start server
    let addr: SocketAddr = format!("{}:{}", config.server.host, config.server.port)
        .parse()
        .expect("Invalid address");

    let listener = TcpListener::bind(addr).await?;

    info!("Listening on http://{}", addr);

    axum::serve(listener, app).await?;

    Ok(())
}

fn print_banner() {
    info!("Surf Media Engine v{}", env!("CARGO_PKG_VERSION"));
}
