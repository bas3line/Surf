/**
 * DI Tokens
 * Symbols used to identify services in the container
 */

/**
 * Infrastructure tokens
 */
export const TOKENS = {
  // Infrastructure
  Database: Symbol("Database"),
  Cache: Symbol("Cache"),
  Redis: Symbol("Redis"),
  Nats: Symbol("Nats"),
  Logger: Symbol("Logger"),

  // Repositories
  UserRepository: Symbol("UserRepository"),
  CallRepository: Symbol("CallRepository"),
  ContactRepository: Symbol("ContactRepository"),
  NotificationRepository: Symbol("NotificationRepository"),
  RecordingRepository: Symbol("RecordingRepository"),

  // Services
  AuthService: Symbol("AuthService"),
  CallService: Symbol("CallService"),
  ContactService: Symbol("ContactService"),
  NotificationService: Symbol("NotificationService"),
  RecordingService: Symbol("RecordingService"),
  ScheduleService: Symbol("ScheduleService"),
  ChatService: Symbol("ChatService"),
  PollsService: Symbol("PollsService"),
  NotesService: Symbol("NotesService"),
  AiNotesService: Symbol("AiNotesService"),
  WhiteboardService: Symbol("WhiteboardService"),
  FeedbackService: Symbol("FeedbackService"),
  AnalyticsService: Symbol("AnalyticsService"),
  CalendarService: Symbol("CalendarService"),
  CachingService: Symbol("CachingService"),

  // Event Publisher/Subscriber
  EventPublisher: Symbol("EventPublisher"),
  EventSubscriber: Symbol("EventSubscriber"),

  // Job Queue
  JobQueue: Symbol("JobQueue"),

  // Config
  Config: Symbol("Config"),
} as const;

/**
 * Type helper to get the type from a token
 * Usage: type DbType = TokenType<typeof TOKENS.Database>;
 */
export type TokenType<T extends symbol> = T;
