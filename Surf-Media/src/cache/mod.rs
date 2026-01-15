#![allow(dead_code)]

use anyhow::Result;
use serde::{Serialize, Deserialize, de::DeserializeOwned};
use std::time::Duration;

#[cfg(feature = "redis-cache")]
use redis::{AsyncCommands, Client, aio::ConnectionManager};

/// Cache key prefixes for different data types
pub mod keys {
    pub const ROOM_PREFIX: &str = "surf:media:room:";
    pub const SESSION_PREFIX: &str = "surf:media:session:";
    pub const PARTICIPANT_PREFIX: &str = "surf:media:participant:";
    pub const RATE_LIMIT_PREFIX: &str = "surf:media:ratelimit:";
    pub const LOCK_PREFIX: &str = "surf:media:lock:";
    pub const STATS_PREFIX: &str = "surf:media:stats:";
}

/// Default TTL values (in seconds)
pub mod ttl {
    pub const ROOM: u64 = 3600;         // 1 hour
    pub const SESSION: u64 = 86400;      // 24 hours
    pub const PARTICIPANT: u64 = 3600;   // 1 hour
    pub const RATE_LIMIT: u64 = 60;      // 1 minute
    pub const LOCK: u64 = 30;            // 30 seconds
    pub const STATS: u64 = 300;          // 5 minutes
}

/// Room state stored in cache
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct CachedRoom {
    pub id: String,
    pub participant_count: u32,
    pub is_recording: bool,
    pub created_at: i64,
    pub updated_at: i64,
}

/// Session data stored in cache
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct CachedSession {
    pub user_id: String,
    pub room_id: String,
    pub display_name: Option<String>,
    pub connected_at: i64,
    pub last_activity: i64,
    pub has_audio: bool,
    pub has_video: bool,
    pub audio_muted: bool,
    pub video_muted: bool,
}

/// Participant presence data
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct CachedParticipant {
    pub user_id: String,
    pub room_id: String,
    pub display_name: Option<String>,
    pub server_instance: String,
    pub joined_at: i64,
}

/// Server stats stored in cache
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct CachedStats {
    pub instance_id: String,
    pub rooms: u32,
    pub participants: u32,
    pub tracks: u32,
    pub uptime_seconds: u64,
    pub updated_at: i64,
}

/// Cache configuration
#[derive(Debug, Clone)]
pub struct CacheConfig {
    pub host: String,
    pub port: u16,
    pub username: Option<String>,
    pub password: Option<String>,
    pub pool_size: u32,
    pub connection_timeout: Duration,
    pub default_ttl: Duration,
}

impl Default for CacheConfig {
    fn default() -> Self {
        Self {
            host: "localhost".to_string(),
            port: 6379,
            username: None,
            password: None,
            pool_size: 10,
            connection_timeout: Duration::from_secs(5),
            default_ttl: Duration::from_secs(3600),
        }
    }
}

impl CacheConfig {
    /// Create config from the main application config
    pub fn from_config(config: &crate::config::Config) -> Self {
        Self {
            host: config.redis.host.clone(),
            port: config.redis.port,
            username: config.redis.username.clone(),
            password: config.redis.password.clone(),
            ..Default::default()
        }
    }

    /// Build Redis connection URL
    pub fn connection_url(&self) -> String {
        let auth = match (&self.username, &self.password) {
            (Some(user), Some(pass)) => format!("{}:{}@", user, pass),
            (None, Some(pass)) => format!(":{}@", pass),
            _ => String::new(),
        };
        format!("redis://{}{}:{}", auth, self.host, self.port)
    }
}

/// Redis cache manager
#[cfg(feature = "redis-cache")]
pub struct CacheManager {
    conn: ConnectionManager,
    config: CacheConfig,
    instance_id: String,
}

#[cfg(feature = "redis-cache")]
impl CacheManager {
    /// Create a new cache manager
    pub async fn new(config: CacheConfig) -> Result<Self> {
        let url = config.connection_url();

        let client = Client::open(url)?;
        let conn = ConnectionManager::new(client).await?;

        let instance_id = uuid::Uuid::new_v4().to_string();

        Ok(Self {
            conn,
            config,
            instance_id,
        })
    }

    /// Get a value from cache
    pub async fn get<T: DeserializeOwned>(&self, key: &str) -> Result<Option<T>> {
        let mut conn = self.conn.clone();
        let value: Option<String> = conn.get(key).await?;

        match value {
            Some(json) => {
                let parsed: T = serde_json::from_str(&json)?;
                Ok(Some(parsed))
            }
            None => Ok(None),
        }
    }

    /// Set a value in cache with TTL
    pub async fn set<T: Serialize>(&self, key: &str, value: &T, ttl_secs: u64) -> Result<()> {
        let mut conn = self.conn.clone();
        let json = serde_json::to_string(value)?;
        conn.set_ex::<_, _, ()>(key, json, ttl_secs).await?;
        Ok(())
    }

    /// Set a value in cache without TTL
    pub async fn set_persistent<T: Serialize>(&self, key: &str, value: &T) -> Result<()> {
        let mut conn = self.conn.clone();
        let json = serde_json::to_string(value)?;
        conn.set::<_, _, ()>(key, json).await?;
        Ok(())
    }

    /// Delete a key from cache
    pub async fn delete(&self, key: &str) -> Result<bool> {
        let mut conn = self.conn.clone();
        let deleted: i32 = conn.del(key).await?;
        Ok(deleted > 0)
    }

    /// Check if a key exists
    pub async fn exists(&self, key: &str) -> Result<bool> {
        let mut conn = self.conn.clone();
        let exists: bool = conn.exists(key).await?;
        Ok(exists)
    }

    /// Increment a counter
    pub async fn incr(&self, key: &str) -> Result<i64> {
        let mut conn = self.conn.clone();
        let value: i64 = conn.incr(key, 1).await?;
        Ok(value)
    }

    /// Decrement a counter
    pub async fn decr(&self, key: &str) -> Result<i64> {
        let mut conn = self.conn.clone();
        let value: i64 = conn.decr(key, 1).await?;
        Ok(value)
    }

    /// Set expiry on a key
    pub async fn expire(&self, key: &str, ttl_secs: u64) -> Result<bool> {
        let mut conn = self.conn.clone();
        let result: bool = conn.expire(key, ttl_secs as i64).await?;
        Ok(result)
    }

    /// Get all keys matching a pattern
    pub async fn keys(&self, pattern: &str) -> Result<Vec<String>> {
        let mut conn = self.conn.clone();
        let keys: Vec<String> = conn.keys(pattern).await?;
        Ok(keys)
    }

    // ═══════════════════════════════════════════════════════════════════════════
    // Room Operations
    // ═══════════════════════════════════════════════════════════════════════════

    /// Cache room state
    pub async fn set_room(&self, room: &CachedRoom) -> Result<()> {
        let key = format!("{}{}", keys::ROOM_PREFIX, room.id);
        self.set(&key, room, ttl::ROOM).await
    }

    /// Get cached room state
    pub async fn get_room(&self, room_id: &str) -> Result<Option<CachedRoom>> {
        let key = format!("{}{}", keys::ROOM_PREFIX, room_id);
        self.get(&key).await
    }

    /// Delete room from cache
    pub async fn delete_room(&self, room_id: &str) -> Result<bool> {
        let key = format!("{}{}", keys::ROOM_PREFIX, room_id);
        self.delete(&key).await
    }

    /// Increment room participant count
    pub async fn incr_room_participants(&self, room_id: &str) -> Result<i64> {
        let key = format!("{}{}:participants", keys::ROOM_PREFIX, room_id);
        let count = self.incr(&key).await?;
        self.expire(&key, ttl::ROOM).await?;
        Ok(count)
    }

    /// Decrement room participant count
    pub async fn decr_room_participants(&self, room_id: &str) -> Result<i64> {
        let key = format!("{}{}:participants", keys::ROOM_PREFIX, room_id);
        
        // Check if key exists first to avoid "value is not an integer" error
        let current: Option<i64> = {
            let mut conn = self.conn.clone();
            conn.get(&key).await.ok().flatten()
        };
        
        let count = if current.is_some() && current.unwrap() > 0 {
            self.decr(&key).await?
        } else {
            // Key doesn't exist or is already 0, just delete it
            self.delete(&key).await?;
            0
        };
        
        if count <= 0 {
            self.delete(&key).await?;
        }
        Ok(count)
    }

    /// Get room participant count
    pub async fn get_room_participant_count(&self, room_id: &str) -> Result<i64> {
        let key = format!("{}{}:participants", keys::ROOM_PREFIX, room_id);
        let mut conn = self.conn.clone();
        let count: Option<i64> = conn.get(&key).await?;
        Ok(count.unwrap_or(0))
    }

    // ═══════════════════════════════════════════════════════════════════════════
    // Session Operations
    // ═══════════════════════════════════════════════════════════════════════════

    /// Cache session data
    pub async fn set_session(&self, session: &CachedSession) -> Result<()> {
        let key = format!("{}{}", keys::SESSION_PREFIX, session.user_id);
        self.set(&key, session, ttl::SESSION).await
    }

    /// Get cached session
    pub async fn get_session(&self, user_id: &str) -> Result<Option<CachedSession>> {
        let key = format!("{}{}", keys::SESSION_PREFIX, user_id);
        self.get(&key).await
    }

    /// Delete session from cache
    pub async fn delete_session(&self, user_id: &str) -> Result<bool> {
        let key = format!("{}{}", keys::SESSION_PREFIX, user_id);
        self.delete(&key).await
    }

    /// Update session activity timestamp
    pub async fn touch_session(&self, user_id: &str) -> Result<()> {
        if let Some(mut session) = self.get_session(user_id).await? {
            session.last_activity = chrono::Utc::now().timestamp();
            self.set_session(&session).await?;
        }
        Ok(())
    }

    // ═══════════════════════════════════════════════════════════════════════════
    // Participant Presence Operations
    // ═══════════════════════════════════════════════════════════════════════════

    /// Add participant to room set
    pub async fn add_participant_to_room(&self, room_id: &str, participant: &CachedParticipant) -> Result<()> {
        let set_key = format!("{}{}:members", keys::ROOM_PREFIX, room_id);
        let participant_key = format!("{}{}", keys::PARTICIPANT_PREFIX, participant.user_id);

        let mut conn = self.conn.clone();

        // Add to room's member set
        conn.sadd::<_, _, ()>(&set_key, &participant.user_id).await?;
        conn.expire::<_, ()>(&set_key, ttl::ROOM as i64).await?;

        // Store participant data
        self.set(&participant_key, participant, ttl::PARTICIPANT).await?;

        Ok(())
    }

    /// Remove participant from room
    pub async fn remove_participant_from_room(&self, room_id: &str, user_id: &str) -> Result<()> {
        let set_key = format!("{}{}:members", keys::ROOM_PREFIX, room_id);
        let participant_key = format!("{}{}", keys::PARTICIPANT_PREFIX, user_id);

        let mut conn = self.conn.clone();

        // Remove from room's member set
        conn.srem::<_, _, ()>(&set_key, user_id).await?;

        // Delete participant data
        self.delete(&participant_key).await?;

        Ok(())
    }

    /// Get all participants in a room
    pub async fn get_room_participants(&self, room_id: &str) -> Result<Vec<CachedParticipant>> {
        let set_key = format!("{}{}:members", keys::ROOM_PREFIX, room_id);

        let mut conn = self.conn.clone();
        let member_ids: Vec<String> = conn.smembers(&set_key).await?;

        let mut participants = Vec::new();
        for user_id in member_ids {
            let participant_key = format!("{}{}", keys::PARTICIPANT_PREFIX, user_id);
            if let Some(participant) = self.get::<CachedParticipant>(&participant_key).await? {
                participants.push(participant);
            }
        }

        Ok(participants)
    }

    // ═══════════════════════════════════════════════════════════════════════════
    // Rate Limiting
    // ═══════════════════════════════════════════════════════════════════════════

    /// Check and increment rate limit counter
    /// Returns (allowed, current_count)
    pub async fn check_rate_limit(&self, key: &str, limit: u32, window_secs: u64) -> Result<(bool, u32)> {
        let full_key = format!("{}{}", keys::RATE_LIMIT_PREFIX, key);
        let mut conn = self.conn.clone();

        let count: Option<u32> = conn.get(&full_key).await?;
        let current = count.unwrap_or(0);

        if current >= limit {
            return Ok((false, current));
        }

        let new_count: u32 = conn.incr(&full_key, 1).await?;

        // Set expiry on first increment
        if new_count == 1 {
            conn.expire::<_, ()>(&full_key, window_secs as i64).await?;
        }

        Ok((true, new_count))
    }

    // ═══════════════════════════════════════════════════════════════════════════
    // Distributed Locks
    // ═══════════════════════════════════════════════════════════════════════════

    /// Acquire a distributed lock
    pub async fn acquire_lock(&self, name: &str, ttl_secs: u64) -> Result<bool> {
        let key = format!("{}{}", keys::LOCK_PREFIX, name);
        let mut conn = self.conn.clone();

        // Use SET NX EX for atomic lock acquisition
        let result: Option<String> = redis::cmd("SET")
            .arg(&key)
            .arg(&self.instance_id)
            .arg("NX")
            .arg("EX")
            .arg(ttl_secs)
            .query_async(&mut conn)
            .await?;

        Ok(result.is_some())
    }

    /// Release a distributed lock
    pub async fn release_lock(&self, name: &str) -> Result<bool> {
        let key = format!("{}{}", keys::LOCK_PREFIX, name);
        let mut conn = self.conn.clone();

        // Only release if we own the lock
        let owner: Option<String> = conn.get(&key).await?;
        if owner.as_ref() == Some(&self.instance_id) {
            self.delete(&key).await
        } else {
            Ok(false)
        }
    }

    // ═══════════════════════════════════════════════════════════════════════════
    // Stats Operations
    // ═══════════════════════════════════════════════════════════════════════════

    /// Update server stats in cache
    pub async fn update_stats(&self, stats: &CachedStats) -> Result<()> {
        let key = format!("{}{}", keys::STATS_PREFIX, stats.instance_id);
        self.set(&key, stats, ttl::STATS).await
    }

    /// Get all server instance stats
    pub async fn get_all_stats(&self) -> Result<Vec<CachedStats>> {
        let pattern = format!("{}*", keys::STATS_PREFIX);
        let keys = self.keys(&pattern).await?;

        let mut all_stats = Vec::new();
        for key in keys {
            if let Some(stats) = self.get::<CachedStats>(&key).await? {
                all_stats.push(stats);
            }
        }

        Ok(all_stats)
    }

    // ═══════════════════════════════════════════════════════════════════════════
    // Pub/Sub Operations
    // ═══════════════════════════════════════════════════════════════════════════

    /// Publish a message to a channel
    pub async fn publish(&self, channel: &str, message: &str) -> Result<()> {
        let mut conn = self.conn.clone();
        conn.publish::<_, _, ()>(channel, message).await?;
        Ok(())
    }

    /// Health check
    pub async fn health_check(&self) -> Result<bool> {
        let mut conn = self.conn.clone();
        let pong: String = redis::cmd("PING").query_async(&mut conn).await?;
        Ok(pong == "PONG")
    }

    /// Get instance ID
    pub fn instance_id(&self) -> &str {
        &self.instance_id
    }
}

/// No-op cache manager when Redis is not enabled
#[cfg(not(feature = "redis-cache"))]
pub struct CacheManager {
    instance_id: String,
}

#[cfg(not(feature = "redis-cache"))]
impl CacheManager {
    pub async fn new(_config: CacheConfig) -> Result<Self> {
        warn!("Redis cache is disabled - using no-op cache manager");
        Ok(Self {
            instance_id: uuid::Uuid::new_v4().to_string(),
        })
    }

    pub async fn get<T: DeserializeOwned>(&self, _key: &str) -> Result<Option<T>> {
        Ok(None)
    }

    pub async fn set<T: Serialize>(&self, _key: &str, _value: &T, _ttl_secs: u64) -> Result<()> {
        Ok(())
    }

    pub async fn delete(&self, _key: &str) -> Result<bool> {
        Ok(false)
    }

    pub async fn exists(&self, _key: &str) -> Result<bool> {
        Ok(false)
    }

    pub async fn set_room(&self, _room: &CachedRoom) -> Result<()> {
        Ok(())
    }

    pub async fn get_room(&self, _room_id: &str) -> Result<Option<CachedRoom>> {
        Ok(None)
    }

    pub async fn delete_room(&self, _room_id: &str) -> Result<bool> {
        Ok(false)
    }

    pub async fn incr_room_participants(&self, _room_id: &str) -> Result<i64> {
        Ok(0)
    }

    pub async fn decr_room_participants(&self, _room_id: &str) -> Result<i64> {
        Ok(0)
    }

    pub async fn set_session(&self, _session: &CachedSession) -> Result<()> {
        Ok(())
    }

    pub async fn get_session(&self, _user_id: &str) -> Result<Option<CachedSession>> {
        Ok(None)
    }

    pub async fn delete_session(&self, _user_id: &str) -> Result<bool> {
        Ok(false)
    }

    pub async fn check_rate_limit(&self, _key: &str, _limit: u32, _window_secs: u64) -> Result<(bool, u32)> {
        Ok((true, 0))
    }

    pub async fn acquire_lock(&self, _name: &str, _ttl_secs: u64) -> Result<bool> {
        Ok(true)
    }

    pub async fn release_lock(&self, _name: &str) -> Result<bool> {
        Ok(true)
    }

    pub async fn health_check(&self) -> Result<bool> {
        Ok(true)
    }

    pub fn instance_id(&self) -> &str {
        &self.instance_id
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn test_cache_config_url() {
        let config = CacheConfig {
            host: "localhost".to_string(),
            port: 6379,
            username: None,
            password: None,
            ..Default::default()
        };
        assert_eq!(config.connection_url(), "redis://localhost:6379");

        let config_with_pass = CacheConfig {
            host: "myhost.com".to_string(),
            port: 33396,
            username: Some("default".to_string()),
            password: Some("secret".to_string()),
            ..Default::default()
        };
        assert_eq!(config_with_pass.connection_url(), "redis://default:secret@myhost.com:33396");
    }

    #[test]
    fn test_cached_room_serialization() {
        let room = CachedRoom {
            id: "room1".to_string(),
            participant_count: 5,
            is_recording: true,
            created_at: 1234567890,
            updated_at: 1234567900,
        };

        let json = serde_json::to_string(&room).unwrap();
        let deserialized: CachedRoom = serde_json::from_str(&json).unwrap();

        assert_eq!(room.id, deserialized.id);
        assert_eq!(room.participant_count, deserialized.participant_count);
        assert_eq!(room.is_recording, deserialized.is_recording);
    }
}
