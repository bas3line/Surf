/**
 * Data Generators
 * Helper functions for generating seed data
 */

import type { DataGenerator } from "./types.js";

const firstNames = [
  "James", "Mary", "John", "Patricia", "Robert", "Jennifer", "Michael", "Linda",
  "William", "Elizabeth", "David", "Barbara", "Richard", "Susan", "Joseph", "Jessica",
  "Thomas", "Sarah", "Charles", "Karen", "Christopher", "Nancy", "Daniel", "Lisa",
  "Matthew", "Betty", "Anthony", "Margaret", "Mark", "Sandra", "Alex", "Ashley",
];

const lastNames = [
  "Smith", "Johnson", "Williams", "Brown", "Jones", "Garcia", "Miller", "Davis",
  "Rodriguez", "Martinez", "Hernandez", "Lopez", "Gonzalez", "Wilson", "Anderson",
  "Thomas", "Taylor", "Moore", "Jackson", "Martin", "Lee", "Perez", "Thompson",
  "White", "Harris", "Sanchez", "Clark", "Ramirez", "Lewis", "Robinson", "Walker",
];

const words = [
  "the", "be", "to", "of", "and", "a", "in", "that", "have", "I", "it", "for",
  "not", "on", "with", "he", "as", "you", "do", "at", "this", "but", "his", "by",
  "from", "they", "we", "say", "her", "she", "or", "an", "will", "my", "one", "all",
  "would", "there", "their", "what", "so", "up", "out", "if", "about", "who", "get",
  "which", "go", "me", "when", "make", "can", "like", "time", "no", "just", "him",
  "know", "take", "people", "into", "year", "your", "good", "some", "could", "them",
  "see", "other", "than", "then", "now", "look", "only", "come", "its", "over",
  "think", "also", "back", "after", "use", "two", "how", "our", "work", "first",
  "well", "way", "even", "new", "want", "because", "any", "these", "give", "day",
  "most", "meeting", "call", "schedule", "discuss", "team", "project", "update",
];

const domains = ["example.com", "test.com", "demo.org", "sample.net"];

/**
 * Create a data generator
 */
export function createDataGenerator(seed?: number): DataGenerator {
  // Simple seedable random number generator
  let currentSeed = seed ?? Date.now();

  const random = () => {
    currentSeed = (currentSeed * 1103515245 + 12345) & 0x7fffffff;
    return currentSeed / 0x7fffffff;
  };

  return {
    uuid: () => {
      return "xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx".replace(/[xy]/g, (c) => {
        const r = (random() * 16) | 0;
        const v = c === "x" ? r : (r & 0x3) | 0x8;
        return v.toString(16);
      });
    },

    email: (name?: string) => {
      const firstName = firstNames[Math.floor(random() * firstNames.length)] as string;
      const lastName = lastNames[Math.floor(random() * lastNames.length)] as string;
      const baseName = name?.toLowerCase().replace(/\s+/g, ".") ??
        `${firstName.toLowerCase()}.${lastName.toLowerCase()}`;
      const domain = domains[Math.floor(random() * domains.length)] as string;
      const suffix = Math.floor(random() * 1000);
      return `${baseName}${suffix}@${domain}`;
    },

    name: function() {
      return `${this.firstName()} ${this.lastName()}`;
    },

    firstName: () => {
      return firstNames[Math.floor(random() * firstNames.length)] as string;
    },

    lastName: () => {
      return lastNames[Math.floor(random() * lastNames.length)] as string;
    },

    sentence: (wordCount = 8) => {
      const sentenceWords: string[] = [];
      for (let i = 0; i < wordCount; i++) {
        sentenceWords.push(words[Math.floor(random() * words.length)] as string);
      }
      const firstWord = sentenceWords[0] as string;
      sentenceWords[0] = firstWord.charAt(0).toUpperCase() + firstWord.slice(1);
      return sentenceWords.join(" ") + ".";
    },

    paragraph: (sentenceCount = 4) => {
      const sentences: string[] = [];
      for (let i = 0; i < sentenceCount; i++) {
        const wordCount = 6 + Math.floor(random() * 10);
        const sentenceWords: string[] = [];
        for (let j = 0; j < wordCount; j++) {
          sentenceWords.push(words[Math.floor(random() * words.length)] as string);
        }
        const firstWord = sentenceWords[0] as string;
        sentenceWords[0] = firstWord.charAt(0).toUpperCase() + firstWord.slice(1);
        sentences.push(sentenceWords.join(" ") + ".");
      }
      return sentences.join(" ");
    },

    number: (min = 0, max = 100) => {
      return Math.floor(random() * (max - min + 1)) + min;
    },

    boolean: () => {
      return random() > 0.5;
    },

    date: (start = new Date(2020, 0, 1), end = new Date()) => {
      return new Date(start.getTime() + random() * (end.getTime() - start.getTime()));
    },

    pick: <T>(array: T[]) => {
      return array[Math.floor(random() * array.length)] as T;
    },

    shuffle: <T>(array: T[]) => {
      const shuffled = [...array];
      for (let i = shuffled.length - 1; i > 0; i--) {
        const j = Math.floor(random() * (i + 1));
        const temp = shuffled[i] as T;
        shuffled[i] = shuffled[j] as T;
        shuffled[j] = temp;
      }
      return shuffled;
    },
  };
}

/**
 * Default generator instance
 */
export const generator = createDataGenerator();
