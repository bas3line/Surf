import { spawn } from "child_process";
import { promises as fs } from "fs";
import path from "path";
import { ServiceError } from "../base.service";

/**
 * Video compression quality presets
 */
export type CompressionQuality = "low" | "medium" | "high";

/**
 * Compression configuration
 */
export interface CompressionConfig {
  enabled: boolean;
  quality: CompressionQuality;
  outputFormat: "webm" | "mp4";
  deleteOriginal: boolean;
}

/**
 * Compression result
 */
export interface CompressionResult {
  success: boolean;
  originalSize: number;
  compressedSize: number;
  compressionRatio: number;
  outputPath: string;
  durationMs: number;
  error?: string;
}

/**
 * FFmpeg-based video compression service
 * Compresses recordings to save storage space while maintaining quality
 */
export class CompressionService {
  private config: CompressionConfig;
  private ffmpegPath: string;

  constructor(config?: Partial<CompressionConfig>) {
    this.config = {
      enabled: process.env.COMPRESSION_ENABLED === "true",
      quality: (process.env.COMPRESSION_QUALITY as CompressionQuality) || "medium",
      outputFormat: "webm",
      deleteOriginal: true,
      ...config,
    };

    // FFmpeg path - usually in PATH
    this.ffmpegPath = process.env.FFMPEG_PATH || "ffmpeg";
  }

  /**
   * Check if FFmpeg is available
   */
  async isAvailable(): Promise<boolean> {
    return new Promise((resolve) => {
      const ffmpeg = spawn(this.ffmpegPath, ["-version"]);
      ffmpeg.on("error", () => resolve(false));
      ffmpeg.on("close", (code) => resolve(code === 0));
    });
  }

  /**
   * Get FFmpeg compression parameters based on quality preset
   */
  private getCompressionParams(quality: CompressionQuality): string[] {
    switch (quality) {
      case "low":
        // Fast compression, larger files
        return [
          "-c:v", "libx264",
          "-preset", "ultrafast",
          "-crf", "28",
          "-c:a", "aac",
          "-b:a", "96k",
        ];
      case "high":
        // Slow compression, smaller files, better quality
        return [
          "-c:v", "libx264",
          "-preset", "slow",
          "-crf", "20",
          "-c:a", "aac",
          "-b:a", "192k",
        ];
      case "medium":
      default:
        // Balanced compression
        return [
          "-c:v", "libx264",
          "-preset", "medium",
          "-crf", "23",
          "-c:a", "aac",
          "-b:a", "128k",
        ];
    }
  }

  /**
   * Compress a video file
   */
  async compressVideo(
    inputPath: string,
    outputPath?: string
  ): Promise<CompressionResult> {
    if (!this.config.enabled) {
      const stats = await fs.stat(inputPath);
      return {
        success: true,
        originalSize: stats.size,
        compressedSize: stats.size,
        compressionRatio: 1.0,
        outputPath: inputPath,
        durationMs: 0,
      };
    }

    const startTime = Date.now();

    // Check if input file exists
    try {
      await fs.access(inputPath);
    } catch {
      throw ServiceError.notFound("Input video file", inputPath);
    }

    // Get original file size
    const originalStats = await fs.stat(inputPath);
    const originalSize = originalStats.size;

    // Determine output path
    if (!outputPath) {
      const parsed = path.parse(inputPath);
      outputPath = path.join(
        parsed.dir,
        `${parsed.name}_compressed${parsed.ext}`
      );
    }

    // Build FFmpeg command
    const params = this.getCompressionParams(this.config.quality);
    const args = [
      "-y", // Overwrite output file
      "-i", inputPath,
      ...params,
      "-movflags", "+faststart", // Enable web streaming
      outputPath,
    ];

    // Run FFmpeg
    try {
      await this.runFFmpeg(args);
    } catch (error) {
      return {
        success: false,
        originalSize,
        compressedSize: 0,
        compressionRatio: 0,
        outputPath: inputPath,
        durationMs: Date.now() - startTime,
        error: error instanceof Error ? error.message : "Compression failed",
      };
    }

    // Get compressed file size
    const compressedStats = await fs.stat(outputPath);
    const compressedSize = compressedStats.size;
    const compressionRatio = originalSize / compressedSize;

    // Delete original if configured
    if (this.config.deleteOriginal && outputPath !== inputPath) {
      await fs.unlink(inputPath).catch(() => {
        // Ignore errors
      });
    }

    const durationMs = Date.now() - startTime;

    console.log(
      `[CompressionService] Compressed ${path.basename(inputPath)}: ` +
      `${this.formatBytes(originalSize)} → ${this.formatBytes(compressedSize)} ` +
      `(${compressionRatio.toFixed(2)}x) in ${durationMs}ms`
    );

    return {
      success: true,
      originalSize,
      compressedSize,
      compressionRatio,
      outputPath,
      durationMs,
    };
  }

  /**
   * Run FFmpeg with given arguments
   */
  private runFFmpeg(args: string[]): Promise<void> {
    return new Promise((resolve, reject) => {
      const ffmpeg = spawn(this.ffmpegPath, args);
      let stderr = "";

      ffmpeg.stderr.on("data", (data) => {
        stderr += data.toString();
      });

      ffmpeg.on("error", (error) => {
        reject(new Error(`FFmpeg error: ${error.message}`));
      });

      ffmpeg.on("close", (code) => {
        if (code === 0) {
          resolve();
        } else {
          reject(new Error(`FFmpeg exited with code ${code}: ${stderr}`));
        }
      });
    });
  }

  /**
   * Compress recording after it's been downloaded from storage
   * This is useful for post-processing recordings
   */
  async compressRecording(
    recordingId: string,
    filePath: string
  ): Promise<CompressionResult> {
    if (!this.config.enabled) {
      const stats = await fs.stat(filePath);
      return {
        success: true,
        originalSize: stats.size,
        compressedSize: stats.size,
        compressionRatio: 1.0,
        outputPath: filePath,
        durationMs: 0,
      };
    }

    console.log(`[CompressionService] Compressing recording ${recordingId}...`);

    const parsed = path.parse(filePath);
    const outputPath = path.join(
      parsed.dir,
      `${parsed.name}_compressed.${this.config.outputFormat}`
    );

    try {
      const result = await this.compressVideo(filePath, outputPath);
      return result;
    } catch (error) {
      console.error(
        `[CompressionService] Failed to compress recording ${recordingId}:`,
        error
      );
      throw error;
    }
  }

  /**
   * Get optimal quality based on file size
   */
  getOptimalQuality(fileSizeBytes: number): CompressionQuality {
    const sizeMB = fileSizeBytes / (1024 * 1024);

    if (sizeMB < 10) {
      return "high"; // Small files - use high quality
    } else if (sizeMB < 100) {
      return "medium"; // Medium files - balanced
    } else {
      return "low"; // Large files - prioritize size reduction
    }
  }

  /**
   * Estimate compressed size
   */
  estimateCompressedSize(
    originalSize: number,
    quality: CompressionQuality
  ): number {
    // Rough estimates based on typical compression ratios
    const ratios: Record<CompressionQuality, number> = {
      low: 0.4, // 40% of original
      medium: 0.5, // 50% of original
      high: 0.7, // 70% of original
    };

    return Math.floor(originalSize * ratios[quality]);
  }

  /**
   * Format bytes to human-readable string
   */
  private formatBytes(bytes: number): string {
    if (bytes === 0) return "0 B";
    const k = 1024;
    const sizes = ["B", "KB", "MB", "GB"];
    const i = Math.floor(Math.log(bytes) / Math.log(k));
    return `${(bytes / Math.pow(k, i)).toFixed(2)} ${sizes[i]}`;
  }

  /**
   * Check if compression is enabled
   */
  isEnabled(): boolean {
    return this.config.enabled;
  }

  /**
   * Get current configuration
   */
  getConfig(): CompressionConfig {
    return { ...this.config };
  }
}

// Export singleton instance
export const compressionService = new CompressionService();

