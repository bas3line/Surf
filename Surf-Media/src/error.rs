#![allow(dead_code)]

use axum::{
    http::StatusCode,
    response::{IntoResponse, Response},
    Json,
};
use serde::{Deserialize, Serialize};
use thiserror::Error;

/// Error codes matching TypeScript client expectations
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "SCREAMING_SNAKE_CASE")]
pub enum ErrorCode {
    // Connection errors (1xxx)
    ConnectionFailed = 1001,
    ConnectionTimeout = 1002,
    ConnectionClosed = 1003,
    ConnectionLimitReached = 1004,

    // WebRTC errors (2xxx)
    WebRtcOfferFailed = 2001,
    WebRtcAnswerFailed = 2002,
    WebRtcIceFailed = 2003,
    WebRtcTrackFailed = 2004,
    WebRtcNegotiationFailed = 2005,
    WebRtcCodecUnsupported = 2006,

    // Room errors (3xxx)
    RoomNotFound = 3001,
    RoomFull = 3002,
    RoomClosed = 3003,
    RoomCreationFailed = 3004,

    // Participant errors (4xxx)
    ParticipantNotFound = 4001,
    ParticipantAlreadyExists = 4002,
    ParticipantKicked = 4003,
    ParticipantUnauthorized = 4004,

    // Media errors (5xxx)
    MediaTrackNotFound = 5001,
    MediaTrackFailed = 5002,
    MediaEncodingFailed = 5003,
    MediaDecodingFailed = 5004,
    MediaFormatUnsupported = 5005,
    AudioProcessingFailed = 5006,
    VideoProcessingFailed = 5007,

    // Recording errors (6xxx)
    RecordingNotFound = 6001,
    RecordingAlreadyStarted = 6002,
    RecordingFailed = 6003,
    RecordingStorageFailed = 6004,

    // AI Service errors (7xxx)
    AiServiceUnavailable = 7001,
    AiServiceTimeout = 7002,
    TranscriptionFailed = 7003,
    TranslationFailed = 7004,

    // Rate limiting (8xxx)
    RateLimited = 8001,
    QuotaExceeded = 8002,

    // Server errors (9xxx)
    InternalError = 9001,
    ConfigurationError = 9002,
    ResourceExhausted = 9003,
    ServiceUnavailable = 9004,

    // Validation errors (10xx)
    InvalidInput = 10001,
    InvalidSdp = 10002,
    InvalidIceCandidate = 10003,
    InvalidMessage = 10004,
}

impl ErrorCode {
    pub fn as_str(&self) -> &'static str {
        match self {
            ErrorCode::ConnectionFailed => "CONNECTION_FAILED",
            ErrorCode::ConnectionTimeout => "CONNECTION_TIMEOUT",
            ErrorCode::ConnectionClosed => "CONNECTION_CLOSED",
            ErrorCode::ConnectionLimitReached => "CONNECTION_LIMIT_REACHED",
            ErrorCode::WebRtcOfferFailed => "WEBRTC_OFFER_FAILED",
            ErrorCode::WebRtcAnswerFailed => "WEBRTC_ANSWER_FAILED",
            ErrorCode::WebRtcIceFailed => "WEBRTC_ICE_FAILED",
            ErrorCode::WebRtcTrackFailed => "WEBRTC_TRACK_FAILED",
            ErrorCode::WebRtcNegotiationFailed => "WEBRTC_NEGOTIATION_FAILED",
            ErrorCode::WebRtcCodecUnsupported => "WEBRTC_CODEC_UNSUPPORTED",
            ErrorCode::RoomNotFound => "ROOM_NOT_FOUND",
            ErrorCode::RoomFull => "ROOM_FULL",
            ErrorCode::RoomClosed => "ROOM_CLOSED",
            ErrorCode::RoomCreationFailed => "ROOM_CREATION_FAILED",
            ErrorCode::ParticipantNotFound => "PARTICIPANT_NOT_FOUND",
            ErrorCode::ParticipantAlreadyExists => "PARTICIPANT_ALREADY_EXISTS",
            ErrorCode::ParticipantKicked => "PARTICIPANT_KICKED",
            ErrorCode::ParticipantUnauthorized => "PARTICIPANT_UNAUTHORIZED",
            ErrorCode::MediaTrackNotFound => "MEDIA_TRACK_NOT_FOUND",
            ErrorCode::MediaTrackFailed => "MEDIA_TRACK_FAILED",
            ErrorCode::MediaEncodingFailed => "MEDIA_ENCODING_FAILED",
            ErrorCode::MediaDecodingFailed => "MEDIA_DECODING_FAILED",
            ErrorCode::MediaFormatUnsupported => "MEDIA_FORMAT_UNSUPPORTED",
            ErrorCode::AudioProcessingFailed => "AUDIO_PROCESSING_FAILED",
            ErrorCode::VideoProcessingFailed => "VIDEO_PROCESSING_FAILED",
            ErrorCode::RecordingNotFound => "RECORDING_NOT_FOUND",
            ErrorCode::RecordingAlreadyStarted => "RECORDING_ALREADY_STARTED",
            ErrorCode::RecordingFailed => "RECORDING_FAILED",
            ErrorCode::RecordingStorageFailed => "RECORDING_STORAGE_FAILED",
            ErrorCode::AiServiceUnavailable => "AI_SERVICE_UNAVAILABLE",
            ErrorCode::AiServiceTimeout => "AI_SERVICE_TIMEOUT",
            ErrorCode::TranscriptionFailed => "TRANSCRIPTION_FAILED",
            ErrorCode::TranslationFailed => "TRANSLATION_FAILED",
            ErrorCode::RateLimited => "RATE_LIMITED",
            ErrorCode::QuotaExceeded => "QUOTA_EXCEEDED",
            ErrorCode::InternalError => "INTERNAL_ERROR",
            ErrorCode::ConfigurationError => "CONFIGURATION_ERROR",
            ErrorCode::ResourceExhausted => "RESOURCE_EXHAUSTED",
            ErrorCode::ServiceUnavailable => "SERVICE_UNAVAILABLE",
            ErrorCode::InvalidInput => "INVALID_INPUT",
            ErrorCode::InvalidSdp => "INVALID_SDP",
            ErrorCode::InvalidIceCandidate => "INVALID_ICE_CANDIDATE",
            ErrorCode::InvalidMessage => "INVALID_MESSAGE",
        }
    }

    pub fn http_status(&self) -> StatusCode {
        match self {
            ErrorCode::ConnectionFailed
            | ErrorCode::ConnectionTimeout
            | ErrorCode::ConnectionClosed => StatusCode::BAD_GATEWAY,

            ErrorCode::ConnectionLimitReached
            | ErrorCode::RateLimited
            | ErrorCode::QuotaExceeded => StatusCode::TOO_MANY_REQUESTS,

            ErrorCode::RoomNotFound
            | ErrorCode::ParticipantNotFound
            | ErrorCode::MediaTrackNotFound
            | ErrorCode::RecordingNotFound => StatusCode::NOT_FOUND,

            ErrorCode::RoomFull
            | ErrorCode::ParticipantAlreadyExists
            | ErrorCode::RecordingAlreadyStarted => StatusCode::CONFLICT,

            ErrorCode::ParticipantUnauthorized => StatusCode::UNAUTHORIZED,

            ErrorCode::InvalidInput
            | ErrorCode::InvalidSdp
            | ErrorCode::InvalidIceCandidate
            | ErrorCode::InvalidMessage
            | ErrorCode::WebRtcCodecUnsupported
            | ErrorCode::MediaFormatUnsupported => StatusCode::BAD_REQUEST,

            ErrorCode::AiServiceUnavailable
            | ErrorCode::ServiceUnavailable => StatusCode::SERVICE_UNAVAILABLE,

            ErrorCode::AiServiceTimeout => StatusCode::GATEWAY_TIMEOUT,

            _ => StatusCode::INTERNAL_SERVER_ERROR,
        }
    }
}

/// Main error type for the media engine
#[derive(Error, Debug)]
pub enum MediaError {
    #[error("WebRTC error: {message}")]
    WebRtc {
        code: ErrorCode,
        message: String,
        #[source]
        source: Option<Box<dyn std::error::Error + Send + Sync>>,
    },

    #[error("Room error: {message}")]
    Room {
        code: ErrorCode,
        message: String,
        room_id: Option<String>,
    },

    #[error("Participant error: {message}")]
    Participant {
        code: ErrorCode,
        message: String,
        user_id: Option<String>,
    },

    #[error("Media processing error: {message}")]
    Media {
        code: ErrorCode,
        message: String,
        track_id: Option<String>,
    },

    #[error("Recording error: {message}")]
    Recording {
        code: ErrorCode,
        message: String,
        recording_id: Option<String>,
    },

    #[error("AI service error: {message}")]
    AiService {
        code: ErrorCode,
        message: String,
        #[source]
        source: Option<Box<dyn std::error::Error + Send + Sync>>,
    },

    #[error("Connection error: {message}")]
    Connection {
        code: ErrorCode,
        message: String,
    },

    #[error("Validation error: {message}")]
    Validation {
        code: ErrorCode,
        message: String,
        field: Option<String>,
    },

    #[error("Internal error: {message}")]
    Internal {
        code: ErrorCode,
        message: String,
        #[source]
        source: Option<Box<dyn std::error::Error + Send + Sync>>,
    },
}

impl MediaError {
    pub fn code(&self) -> ErrorCode {
        match self {
            MediaError::WebRtc { code, .. } => *code,
            MediaError::Room { code, .. } => *code,
            MediaError::Participant { code, .. } => *code,
            MediaError::Media { code, .. } => *code,
            MediaError::Recording { code, .. } => *code,
            MediaError::AiService { code, .. } => *code,
            MediaError::Connection { code, .. } => *code,
            MediaError::Validation { code, .. } => *code,
            MediaError::Internal { code, .. } => *code,
        }
    }

    // Convenience constructors
    pub fn webrtc_offer_failed(msg: impl Into<String>) -> Self {
        MediaError::WebRtc {
            code: ErrorCode::WebRtcOfferFailed,
            message: msg.into(),
            source: None,
        }
    }

    pub fn webrtc_answer_failed(msg: impl Into<String>) -> Self {
        MediaError::WebRtc {
            code: ErrorCode::WebRtcAnswerFailed,
            message: msg.into(),
            source: None,
        }
    }

    pub fn room_not_found(room_id: impl Into<String>) -> Self {
        let rid = room_id.into();
        MediaError::Room {
            code: ErrorCode::RoomNotFound,
            message: format!("Room '{}' not found", rid),
            room_id: Some(rid),
        }
    }

    pub fn room_full(room_id: impl Into<String>, max: usize) -> Self {
        let rid = room_id.into();
        MediaError::Room {
            code: ErrorCode::RoomFull,
            message: format!("Room '{}' is full (max {} participants)", rid, max),
            room_id: Some(rid),
        }
    }

    pub fn participant_not_found(user_id: impl Into<String>) -> Self {
        let uid = user_id.into();
        MediaError::Participant {
            code: ErrorCode::ParticipantNotFound,
            message: format!("Participant '{}' not found", uid),
            user_id: Some(uid),
        }
    }

    pub fn ai_unavailable() -> Self {
        MediaError::AiService {
            code: ErrorCode::AiServiceUnavailable,
            message: "AI service is not available".into(),
            source: None,
        }
    }

    pub fn transcription_failed(msg: impl Into<String>) -> Self {
        MediaError::AiService {
            code: ErrorCode::TranscriptionFailed,
            message: msg.into(),
            source: None,
        }
    }

    pub fn audio_processing_failed(msg: impl Into<String>) -> Self {
        MediaError::Media {
            code: ErrorCode::AudioProcessingFailed,
            message: msg.into(),
            track_id: None,
        }
    }

    pub fn internal(msg: impl Into<String>) -> Self {
        MediaError::Internal {
            code: ErrorCode::InternalError,
            message: msg.into(),
            source: None,
        }
    }

    pub fn validation(msg: impl Into<String>, field: Option<String>) -> Self {
        MediaError::Validation {
            code: ErrorCode::InvalidInput,
            message: msg.into(),
            field,
        }
    }

    pub fn rate_limited(msg: impl Into<String>) -> Self {
        MediaError::Connection {
            code: ErrorCode::RateLimited,
            message: msg.into(),
        }
    }
}

/// JSON error response format (compatible with TypeScript)
#[derive(Debug, Serialize)]
pub struct ErrorResponse {
    pub success: bool,
    pub error: ErrorDetail,
}

#[derive(Debug, Serialize)]
pub struct ErrorDetail {
    pub code: String,
    pub message: String,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub details: Option<serde_json::Value>,
}

impl IntoResponse for MediaError {
    fn into_response(self) -> Response {
        let status = self.code().http_status();
        let code = self.code().as_str().to_string();

        // Log the error
        match &self {
            MediaError::Internal { .. } => {
                tracing::error!(error = ?self, "Internal server error");
            }
            MediaError::AiService { .. } => {
                tracing::warn!(error = ?self, "AI service error");
            }
            _ => {
                tracing::debug!(error = ?self, "Request error");
            }
        }

        let response = ErrorResponse {
            success: false,
            error: ErrorDetail {
                code,
                message: self.to_string(),
                details: None,
            },
        };

        (status, Json(response)).into_response()
    }
}

// Automatic conversions from common error types
impl From<webrtc::Error> for MediaError {
    fn from(err: webrtc::Error) -> Self {
        MediaError::WebRtc {
            code: ErrorCode::WebRtcTrackFailed,
            message: err.to_string(),
            source: Some(Box::new(err)),
        }
    }
}

impl From<serde_json::Error> for MediaError {
    fn from(err: serde_json::Error) -> Self {
        MediaError::Validation {
            code: ErrorCode::InvalidMessage,
            message: format!("JSON parsing error: {}", err),
            field: None,
        }
    }
}

impl From<reqwest::Error> for MediaError {
    fn from(err: reqwest::Error) -> Self {
        if err.is_timeout() {
            MediaError::AiService {
                code: ErrorCode::AiServiceTimeout,
                message: "AI service request timed out".into(),
                source: Some(Box::new(err)),
            }
        } else if err.is_connect() {
            MediaError::AiService {
                code: ErrorCode::AiServiceUnavailable,
                message: "Failed to connect to AI service".into(),
                source: Some(Box::new(err)),
            }
        } else {
            MediaError::AiService {
                code: ErrorCode::TranscriptionFailed,
                message: err.to_string(),
                source: Some(Box::new(err)),
            }
        }
    }
}

impl From<std::io::Error> for MediaError {
    fn from(err: std::io::Error) -> Self {
        MediaError::Internal {
            code: ErrorCode::InternalError,
            message: format!("IO error: {}", err),
            source: Some(Box::new(err)),
        }
    }
}

impl From<anyhow::Error> for MediaError {
    fn from(err: anyhow::Error) -> Self {
        MediaError::Internal {
            code: ErrorCode::InternalError,
            message: err.to_string(),
            source: None,
        }
    }
}

/// Result type alias for media operations
pub type MediaResult<T> = Result<T, MediaError>;

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn test_error_codes() {
        let err = MediaError::room_not_found("test-room");
        assert_eq!(err.code(), ErrorCode::RoomNotFound);
        assert_eq!(err.code().http_status(), StatusCode::NOT_FOUND);
    }

    #[test]
    fn test_error_serialization() {
        let response = ErrorResponse {
            success: false,
            error: ErrorDetail {
                code: "ROOM_NOT_FOUND".into(),
                message: "Room not found".into(),
                details: None,
            },
        };
        let json = serde_json::to_string(&response).unwrap();
        assert!(json.contains("ROOM_NOT_FOUND"));
    }
}
