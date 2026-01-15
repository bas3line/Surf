use serde::Deserialize;
use std::env;

/// Server configuration
#[derive(Debug, Clone, Deserialize)]
pub struct Config {
    pub server: ServerConfig,
    pub media: MediaConfig,
    pub services: ServicesConfig,
    pub redis: RedisConfig,
}

#[derive(Debug, Clone, Deserialize)]
pub struct ServerConfig {
    pub host: String,
    pub port: u16,
}

#[derive(Debug, Clone, Deserialize)]
pub struct MediaConfig {
    /// ICE servers for WebRTC
    pub ice_servers: Vec<String>,
    /// Maximum bitrate for video (bps)
    pub max_video_bitrate: u32,
    /// Maximum bitrate for audio (bps)
    pub max_audio_bitrate: u32,
    /// Audio sample rate (Hz) - typically 48000
    pub audio_sample_rate: u32,
    /// Audio channels (1 = mono, 2 = stereo)
    pub audio_channels: u8,
    /// Minimum jitter buffer delay (ms)
    pub jitter_buffer_min_ms: u32,
    /// Maximum jitter buffer delay (ms)
    pub jitter_buffer_max_ms: u32,
}

/// URLs for other Surf services
#[derive(Debug, Clone, Deserialize)]
pub struct ServicesConfig {
    /// AI service URL (Surf-AI)
    pub ai_service_url: String,
    /// TypeScript backend URL (Surf-Service API)
    pub backend_url: String,
}

/// Redis configuration for caching and pub/sub
#[derive(Debug, Clone, Deserialize)]
pub struct RedisConfig {
    /// Redis host
    pub host: String,
    /// Redis port
    pub port: u16,
    /// Redis username (optional)
    pub username: Option<String>,
    /// Redis password (optional)
    pub password: Option<String>,
}

impl Default for Config {
    fn default() -> Self {
        Self {
            server: ServerConfig {
                host: "0.0.0.0".to_string(),
                port: 9091,
            },
            media: MediaConfig {
                ice_servers: vec![
                    "stun:stun.l.google.com:19302".to_string(),
                    "stun:stun1.l.google.com:19302".to_string(),
                ],
                max_video_bitrate: 2_500_000,
                max_audio_bitrate: 64_000,
                audio_sample_rate: 48_000,
                audio_channels: 2,
                jitter_buffer_min_ms: 20,
                jitter_buffer_max_ms: 200,
            },
            services: ServicesConfig {
                ai_service_url: "http://localhost:3001".to_string(),
                backend_url: "http://localhost:1284".to_string(),
            },
            redis: RedisConfig {
                host: "localhost".to_string(),
                port: 6379,
                username: None,
                password: None,
            },
        }
    }
}

impl Config {
    /// Load configuration from environment variables
    pub fn from_env() -> Self {
        let mut config = Config::default();

        // Server config
        if let Ok(host) = env::var("MEDIA_HOST") {
            config.server.host = host;
        }
        if let Ok(port) = env::var("MEDIA_PORT") {
            if let Ok(p) = port.parse() {
                config.server.port = p;
            }
        }

        // Media config
        if let Ok(ice_servers) = env::var("ICE_SERVERS") {
            config.media.ice_servers = ice_servers.split(',').map(String::from).collect();
        }
        if let Ok(bitrate) = env::var("MAX_VIDEO_BITRATE") {
            if let Ok(b) = bitrate.parse() {
                config.media.max_video_bitrate = b;
            }
        }
        if let Ok(bitrate) = env::var("MAX_AUDIO_BITRATE") {
            if let Ok(b) = bitrate.parse() {
                config.media.max_audio_bitrate = b;
            }
        }
        if let Ok(sample_rate) = env::var("AUDIO_SAMPLE_RATE") {
            if let Ok(sr) = sample_rate.parse() {
                config.media.audio_sample_rate = sr;
            }
        }
        if let Ok(channels) = env::var("AUDIO_CHANNELS") {
            if let Ok(ch) = channels.parse() {
                config.media.audio_channels = ch;
            }
        }
        if let Ok(min_ms) = env::var("JITTER_BUFFER_MIN_MS") {
            if let Ok(ms) = min_ms.parse() {
                config.media.jitter_buffer_min_ms = ms;
            }
        }
        if let Ok(max_ms) = env::var("JITTER_BUFFER_MAX_MS") {
            if let Ok(ms) = max_ms.parse() {
                config.media.jitter_buffer_max_ms = ms;
            }
        }

        // Service URLs
        if let Ok(url) = env::var("AI_SERVICE_URL") {
            config.services.ai_service_url = url;
        }
        if let Ok(url) = env::var("BACKEND_URL") {
            config.services.backend_url = url;
        }

        // Redis config
        if let Ok(host) = env::var("REDIS_HOST") {
            config.redis.host = host;
        }
        if let Ok(port) = env::var("REDIS_PORT") {
            if let Ok(p) = port.parse() {
                config.redis.port = p;
            }
        }
        if let Ok(username) = env::var("REDIS_USERNAME") {
            if !username.is_empty() {
                config.redis.username = Some(username);
            }
        }
        if let Ok(password) = env::var("REDIS_PASSWORD") {
            if !password.is_empty() {
                config.redis.password = Some(password);
            }
        }

        config
    }

    /// Get Redis connection URL
    #[allow(dead_code)]
    pub fn redis_url(&self) -> String {
        let auth = match (&self.redis.username, &self.redis.password) {
            (Some(user), Some(pass)) => format!("{}:{}@", user, pass),
            (None, Some(pass)) => format!(":{}@", pass),
            _ => String::new(),
        };
        format!("redis://{}{}:{}", auth, self.redis.host, self.redis.port)
    }
}
