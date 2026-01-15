use std::time::Duration;
use std::path::Path;
use tracing::{info, warn, error, debug};

use aws_sdk_s3::Client as S3Client;
use aws_sdk_s3::config::{BehaviorVersion, Credentials, Region};
use aws_sdk_s3::presigning::PresigningConfig;
use aws_sdk_s3::primitives::ByteStream;

/// Storage provider type
#[derive(Debug, Clone, Copy, PartialEq)]
#[allow(dead_code)]
pub enum StorageProvider {
    BackblazeB2,
    CloudflareR2,
}

impl std::fmt::Display for StorageProvider {
    fn fmt(&self, f: &mut std::fmt::Formatter<'_>) -> std::fmt::Result {
        match self {
            StorageProvider::BackblazeB2 => write!(f, "Backblaze B2"),
            StorageProvider::CloudflareR2 => write!(f, "Cloudflare R2"),
        }
    }
}

/// Backblaze B2 S3-compatible configuration (PRIMARY)
#[derive(Debug, Clone)]
pub struct B2Config {
    pub key_id: String,
    pub application_key: String,
    pub bucket_name: String,
    #[allow(dead_code)]
    pub bucket_id: String,
    pub endpoint: String,
    pub region: String,
}

impl B2Config {
    pub fn from_env() -> Option<Self> {
        let key_id = std::env::var("B2_KEY_ID").ok()?;
        let application_key = std::env::var("B2_APPLICATION_KEY").ok()?;
        let bucket_name = std::env::var("B2_BUCKET_NAME").ok()?;
        let bucket_id = std::env::var("B2_BUCKET_ID").ok()?;
        let endpoint = std::env::var("B2_ENDPOINT")
            .unwrap_or_else(|_| "https://s3.eu-central-003.backblazeb2.com".to_string());
        let region = std::env::var("B2_REGION")
            .unwrap_or_else(|_| "eu-central-003".to_string());

        Some(Self {
            key_id,
            application_key,
            bucket_name,
            bucket_id,
            endpoint,
            region,
        })
    }

    #[allow(dead_code)]
    pub fn endpoint_url(&self) -> String {
        self.endpoint.clone()
    }
}

/// Cloudflare R2 configuration (BACKUP)
#[derive(Debug, Clone)]
pub struct R2Config {
    pub account_id: String,
    pub access_key_id: String,
    pub secret_access_key: String,
    pub bucket_name: String,
    #[allow(dead_code)]
    pub public_url: Option<String>,
}

impl R2Config {
    pub fn from_env() -> Option<Self> {
        let account_id = std::env::var("R2_ACCOUNT_ID").ok()?;
        let access_key_id = std::env::var("R2_ACCESS_KEY_ID").ok()?;
        let secret_access_key = std::env::var("R2_SECRET_ACCESS_KEY").ok()?;
        let bucket_name = std::env::var("R2_BUCKET_NAME").ok()?;
        let public_url = std::env::var("R2_PUBLIC_URL").ok();

        Some(Self {
            account_id,
            access_key_id,
            secret_access_key,
            bucket_name,
            public_url,
        })
    }

    pub fn endpoint_url(&self) -> String {
        format!("https://{}.r2.cloudflarestorage.com", self.account_id)
    }
}

/// S3-compatible storage with B2 primary and R2 backup
#[derive(Clone)]
pub struct S3Storage {
    primary_client: Option<S3Client>,
    primary_bucket: Option<String>,
    #[allow(dead_code)]
    primary_endpoint: Option<String>,
    backup_client: Option<S3Client>,
    backup_bucket: Option<String>,
    #[allow(dead_code)]
    backup_endpoint: Option<String>,
}

impl S3Storage {
    /// Create storage with B2 as primary and R2 as backup
    pub fn from_env() -> Option<Self> {
        let b2_config = B2Config::from_env();
        let r2_config = R2Config::from_env();

        if b2_config.is_none() && r2_config.is_none() {
            warn!("No storage configured (neither B2 nor R2)");
            return None;
        }

        let (primary_client, primary_bucket, primary_endpoint) = if let Some(b2) = &b2_config {
            let credentials = Credentials::new(
                &b2.key_id,
                &b2.application_key,
                None,
                None,
                "b2",
            );
            let config = aws_sdk_s3::Config::builder()
                .behavior_version(BehaviorVersion::latest())
                .credentials_provider(credentials)
                .region(Region::new(b2.region.clone()))
                .endpoint_url(&b2.endpoint)
                .force_path_style(true)
                .build();
            let client = S3Client::from_conf(config);
            info!("Backblaze B2 configured as PRIMARY storage: {}", b2.bucket_name);
            (Some(client), Some(b2.bucket_name.clone()), Some(b2.endpoint.clone()))
        } else {
            (None, None, None)
        };

        let (backup_client, backup_bucket, backup_endpoint) = if let Some(r2) = &r2_config {
            let credentials = Credentials::new(
                &r2.access_key_id,
                &r2.secret_access_key,
                None,
                None,
                "r2",
            );
            let endpoint = r2.endpoint_url();
            let config = aws_sdk_s3::Config::builder()
                .behavior_version(BehaviorVersion::latest())
                .credentials_provider(credentials)
                .region(Region::new("auto"))
                .endpoint_url(&endpoint)
                .force_path_style(true)
                .build();
            let client = S3Client::from_conf(config);
            info!("Cloudflare R2 configured as BACKUP storage: {}", r2.bucket_name);
            (Some(client), Some(r2.bucket_name.clone()), Some(endpoint))
        } else {
            (None, None, None)
        };

        Some(Self {
            primary_client,
            primary_bucket,
            primary_endpoint,
            backup_client,
            backup_bucket,
            backup_endpoint,
        })
    }

    /// Upload with automatic failover
    #[allow(dead_code)]
    pub async fn upload(&self, key: &str, data: Vec<u8>, content_type: &str) -> anyhow::Result<(String, StorageProvider)> {
        // Try primary (B2) first
        if let (Some(client), Some(bucket), Some(endpoint)) = (&self.primary_client, &self.primary_bucket, &self.primary_endpoint) {
            match self.do_upload(client, bucket, key, data.clone(), content_type).await {
                Ok(_) => {
                    let url = format!("{}/{}/{}", endpoint, bucket, key);
                    info!("Uploaded to B2: {}", key);
                    return Ok((url, StorageProvider::BackblazeB2));
                }
                Err(e) => {
                    error!("B2 upload failed, trying R2 backup: {}", e);
                }
            }
        }

        // Fallback to backup (R2)
        if let (Some(client), Some(bucket), Some(endpoint)) = (&self.backup_client, &self.backup_bucket, &self.backup_endpoint) {
            self.do_upload(client, bucket, key, data, content_type).await?;
            let url = format!("{}/{}", endpoint, key);
            info!("Uploaded to R2 (backup): {}", key);
            return Ok((url, StorageProvider::CloudflareR2));
        }

        Err(anyhow::anyhow!("No storage providers available"))
    }

    #[allow(dead_code)]
    async fn do_upload(&self, client: &S3Client, bucket: &str, key: &str, data: Vec<u8>, content_type: &str) -> anyhow::Result<()> {
        let body = ByteStream::from(data);
        client
            .put_object()
            .bucket(bucket)
            .key(key)
            .body(body)
            .content_type(content_type)
            .send()
            .await
            .map_err(|e| anyhow::anyhow!("Upload failed: {}", e))?;
        Ok(())
    }

    /// Upload recording with failover
    #[allow(dead_code)]
    pub async fn upload_recording(&self, recording_id: &str, data: Vec<u8>) -> anyhow::Result<(String, String, StorageProvider)> {
        let key = format!("recordings/{}.webm", recording_id);
        let (url, provider) = self.upload(&key, data, "video/webm").await?;
        Ok((key, url, provider))
    }

    /// Stream upload for large files
    #[allow(dead_code)]
    pub async fn upload_recording_stream(&self, recording_id: &str, file_path: &Path) -> anyhow::Result<(String, String, StorageProvider)> {
        let key = format!("recordings/{}.webm", recording_id);
        
        // Try B2 first
        if let (Some(client), Some(bucket), Some(endpoint)) = (&self.primary_client, &self.primary_bucket, &self.primary_endpoint) {
            match self.do_stream_upload(client, bucket, &key, file_path).await {
                Ok(_) => {
                    let url = format!("{}/{}/{}", endpoint, bucket, key);
                    info!("Stream uploaded to B2: {}", key);
                    return Ok((key, url, StorageProvider::BackblazeB2));
                }
                Err(e) => {
                    error!("B2 stream upload failed, trying R2: {}", e);
                }
            }
        }

        // Fallback to R2
        if let (Some(client), Some(bucket), Some(endpoint)) = (&self.backup_client, &self.backup_bucket, &self.backup_endpoint) {
            self.do_stream_upload(client, bucket, &key, file_path).await?;
            let url = format!("{}/{}", endpoint, key);
            info!("Stream uploaded to R2 (backup): {}", key);
            return Ok((key, url, StorageProvider::CloudflareR2));
        }

        Err(anyhow::anyhow!("No storage providers available"))
    }

    #[allow(dead_code)]
    async fn do_stream_upload(&self, client: &S3Client, bucket: &str, key: &str, file_path: &Path) -> anyhow::Result<()> {
        let body = ByteStream::from_path(file_path)
            .await
            .map_err(|e| anyhow::anyhow!("Failed to read file: {}", e))?;
        
        client
            .put_object()
            .bucket(bucket)
            .key(key)
            .body(body)
            .content_type("video/webm")
            .send()
            .await
            .map_err(|e| anyhow::anyhow!("Stream upload failed: {}", e))?;
        Ok(())
    }

    /// Get presigned URL (tries primary first, then backup)
    pub async fn get_presigned_url(&self, key: &str, expires_in_secs: u64) -> anyhow::Result<String> {
        let presign_config = PresigningConfig::builder()
            .expires_in(Duration::from_secs(expires_in_secs))
            .build()
            .map_err(|e| anyhow::anyhow!("Presign config error: {}", e))?;

        // Try B2 first
        if let (Some(client), Some(bucket)) = (&self.primary_client, &self.primary_bucket) {
            match client
                .get_object()
                .bucket(bucket)
                .key(key)
                .presigned(presign_config.clone())
                .await
            {
                Ok(req) => return Ok(req.uri().to_string()),
                Err(e) => {
                    debug!("B2 presign failed, trying R2: {}", e);
                }
            }
        }

        // Try R2
        if let (Some(client), Some(bucket)) = (&self.backup_client, &self.backup_bucket) {
            let req = client
                .get_object()
                .bucket(bucket)
                .key(key)
                .presigned(presign_config)
                .await
                .map_err(|e| anyhow::anyhow!("Presign failed: {}", e))?;
            return Ok(req.uri().to_string());
        }

        Err(anyhow::anyhow!("No storage configured"))
    }

    pub async fn get_recording_url(&self, recording_id: &str, expires_in_secs: u64) -> anyhow::Result<String> {
        let key = format!("recordings/{}.webm", recording_id);
        self.get_presigned_url(&key, expires_in_secs).await
    }

    #[allow(dead_code)]
    pub async fn delete(&self, key: &str) -> anyhow::Result<()> {
        // Delete from both storages
        if let (Some(client), Some(bucket)) = (&self.primary_client, &self.primary_bucket) {
            let _ = client.delete_object().bucket(bucket).key(key).send().await;
        }
        if let (Some(client), Some(bucket)) = (&self.backup_client, &self.backup_bucket) {
            let _ = client.delete_object().bucket(bucket).key(key).send().await;
        }
        info!("Deleted: {}", key);
        Ok(())
    }
    
    /// Get primary client (B2) or error
    fn get_primary_client(&self) -> anyhow::Result<&S3Client> {
        self.primary_client.as_ref()
            .ok_or_else(|| anyhow::anyhow!("No primary storage client available"))
    }
    
    /// Get primary bucket name
    fn get_primary_bucket(&self) -> &str {
        self.primary_bucket.as_ref()
            .map(|s| s.as_str())
            .unwrap_or("default-bucket")
    }
    
    /// Upload a file from disk to S3
    pub async fn upload_file(&self, file_path: &Path, key: &str) -> anyhow::Result<()> {
        let body = ByteStream::from_path(file_path)
            .await
            .map_err(|e| anyhow::anyhow!("Failed to read file: {}", e))?;
        
        let client = self.get_primary_client()?;
        let bucket = self.get_primary_bucket();
        
        client
            .put_object()
            .bucket(bucket)
            .key(key)
            .body(body)
            .content_type("video/webm")
            .send()
            .await
            .map_err(|e| anyhow::anyhow!("Upload failed: {}", e))?;
        
        info!("Uploaded file to {}", key);
        Ok(())
    }
    
    /// Download a file from S3
    pub async fn download_file(&self, key: &str, local_path: &Path) -> anyhow::Result<()> {
        let client = self.get_primary_client()?;
        let bucket = self.get_primary_bucket();
        
        let response = client
            .get_object()
            .bucket(bucket)
            .key(key)
            .send()
            .await?;
        
        let data = response.body.collect().await?;
        let mut file = tokio::fs::File::create(local_path).await?;
        use tokio::io::AsyncWriteExt;
        file.write_all(&data.into_bytes()).await?;
        file.flush().await?;
        
        debug!("Downloaded {} to {}", key, local_path.display());
        Ok(())
    }
    
    /// Delete an object from S3
    pub async fn delete_object(&self, key: &str) -> anyhow::Result<()> {
        let client = self.get_primary_client()?;
        let bucket = self.get_primary_bucket();
        
        client
            .delete_object()
            .bucket(bucket)
            .key(key)
            .send()
            .await?;
        
        debug!("Deleted object: {}", key);
        Ok(())
    }

    #[allow(dead_code)]
    pub async fn delete_recording(&self, recording_id: &str) -> anyhow::Result<()> {
        let key = format!("recordings/{}.webm", recording_id);
        self.delete(&key).await
    }

    #[allow(dead_code)]
    pub fn has_storage(&self) -> bool {
        self.primary_client.is_some() || self.backup_client.is_some()
    }
}
