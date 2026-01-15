use axum::{
    extract::{Request, State},
    http::{header, StatusCode},
    middleware::Next,
    response::{IntoResponse, Response},
    Json,
};
use serde::{Deserialize, Serialize};
use std::sync::Arc;
use tracing::{debug, warn};

/// User info extracted from token validation
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct AuthUser {
    pub id: String,
    pub email: Option<String>,
}

/// Auth configuration
#[derive(Debug, Clone)]
pub struct AuthConfig {
    /// Backend service URL for token validation
    pub backend_url: String,
    /// Internal API key for service-to-service calls
    pub internal_api_key: Option<String>,
}

/// Auth state for middleware
#[derive(Clone)]
pub struct AuthState {
    pub config: AuthConfig,
    pub http_client: reqwest::Client,
}

impl AuthState {
    pub fn new(backend_url: String, internal_api_key: Option<String>) -> Self {
        Self {
            config: AuthConfig {
                backend_url,
                internal_api_key,
            },
            http_client: reqwest::Client::builder()
                .timeout(std::time::Duration::from_secs(5))
                .build()
                .expect("Failed to create HTTP client"),
        }
    }

    /// Validate a session token with the backend service
    pub async fn validate_token(&self, token: &str) -> Option<AuthUser> {
        let url = format!("{}/api/auth/get-session", self.config.backend_url);

        let response = self.http_client
            .get(&url)
            .header("Cookie", format!("better-auth.session_token={}", token))
            .send()
            .await
            .ok()?;

        if !response.status().is_success() {
            debug!("Token validation failed: status {}", response.status());
            return None;
        }

        #[derive(Deserialize)]
        struct SessionResponse {
            user: Option<SessionUser>,
        }

        #[derive(Deserialize)]
        struct SessionUser {
            id: String,
            email: Option<String>,
        }

        let session: SessionResponse = response.json().await.ok()?;
        session.user.map(|u| AuthUser {
            id: u.id,
            email: u.email,
        })
    }

    /// Validate an internal API key
    pub fn validate_api_key(&self, api_key: &str) -> bool {
        match &self.config.internal_api_key {
            Some(expected) => api_key == expected,
            None => {
                warn!("Internal API key not configured - denying access");
                false
            }
        }
    }
}

/// Error response for auth failures
#[derive(Serialize)]
pub struct AuthError {
    pub error: String,
    pub code: String,
}

/// Middleware that requires authentication
/// Extracts token from Authorization header or cookie and validates with backend
pub async fn require_auth(
    State(auth_state): State<Arc<AuthState>>,
    mut request: Request,
    next: Next,
) -> Response {
    // Try to get token from Authorization header first
    let token = request
        .headers()
        .get(header::AUTHORIZATION)
        .and_then(|v| v.to_str().ok())
        .and_then(|v| v.strip_prefix("Bearer "))
        .map(String::from)
        .or_else(|| {
            // Fall back to cookie
            request
                .headers()
                .get(header::COOKIE)
                .and_then(|v| v.to_str().ok())
                .and_then(|cookies| {
                    cookies
                        .split(';')
                        .find_map(|c| {
                            let c = c.trim();
                            if c.starts_with("better-auth.session_token=") {
                                Some(c.trim_start_matches("better-auth.session_token=").to_string())
                            } else {
                                None
                            }
                        })
                })
        });

    let Some(token) = token else {
        return (
            StatusCode::UNAUTHORIZED,
            Json(AuthError {
                error: "Authentication required".to_string(),
                code: "UNAUTHORIZED".to_string(),
            }),
        ).into_response();
    };

    // Validate token with backend
    let Some(user) = auth_state.validate_token(&token).await else {
        return (
            StatusCode::UNAUTHORIZED,
            Json(AuthError {
                error: "Invalid or expired token".to_string(),
                code: "INVALID_TOKEN".to_string(),
            }),
        ).into_response();
    };

    // Store user in request extensions for handlers to access
    request.extensions_mut().insert(user);
    next.run(request).await
}

/// Middleware for internal service-to-service calls
/// Validates X-API-Key header
pub async fn require_api_key(
    State(auth_state): State<Arc<AuthState>>,
    request: Request,
    next: Next,
) -> Response {
    let api_key = request
        .headers()
        .get("X-API-Key")
        .and_then(|v| v.to_str().ok());

    let Some(api_key) = api_key else {
        return (
            StatusCode::UNAUTHORIZED,
            Json(AuthError {
                error: "API key required".to_string(),
                code: "API_KEY_REQUIRED".to_string(),
            }),
        ).into_response();
    };

    if !auth_state.validate_api_key(api_key) {
        return (
            StatusCode::UNAUTHORIZED,
            Json(AuthError {
                error: "Invalid API key".to_string(),
                code: "INVALID_API_KEY".to_string(),
            }),
        ).into_response();
    }

    next.run(request).await
}

/// Input validation for room and user IDs
/// Prevents path traversal and injection attacks
pub fn validate_id(id: &str) -> bool {
    // IDs must be:
    // - Non-empty
    // - Between 1 and 128 characters
    // - Only contain alphanumeric characters, hyphens, and underscores
    // - Not start with a hyphen or underscore
    if id.is_empty() || id.len() > 128 {
        return false;
    }

    let first_char = id.chars().next().unwrap();
    if first_char == '-' || first_char == '_' {
        return false;
    }

    id.chars().all(|c| c.is_alphanumeric() || c == '-' || c == '_')
}

/// Sanitize display name to prevent XSS
pub fn sanitize_display_name(name: &str) -> String {
    // Remove any HTML-like content and limit length
    let sanitized: String = name
        .chars()
        .filter(|c| !matches!(c, '<' | '>' | '&' | '"' | '\''))
        .take(100)
        .collect();
    sanitized.trim().to_string()
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn test_validate_id() {
        assert!(validate_id("abc123"));
        assert!(validate_id("room-1"));
        assert!(validate_id("user_123"));
        assert!(validate_id("a"));

        assert!(!validate_id(""));
        assert!(!validate_id("-starts-with-hyphen"));
        assert!(!validate_id("_starts-with-underscore"));
        assert!(!validate_id("has spaces"));
        assert!(!validate_id("has/slash"));
        assert!(!validate_id("has..dots"));
        assert!(!validate_id(&"a".repeat(129)));
    }

    #[test]
    fn test_sanitize_display_name() {
        assert_eq!(sanitize_display_name("John Doe"), "John Doe");
        assert_eq!(sanitize_display_name("<script>alert('xss')</script>"), "scriptalert(xss)/script");
        assert_eq!(sanitize_display_name("  trimmed  "), "trimmed");
    }
}
