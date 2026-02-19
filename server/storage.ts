import { type User, type InsertUser, type SmsSubscriber, type InsertSmsSubscriber, users, smsSubscribers } from "@shared/schema";
import { db } from "./db";
import { eq } from "drizzle-orm";

export interface IStorage {
  getUser(id: string): Promise<User | undefined>;
  getUserByUsername(username: string): Promise<User | undefined>;
  createUser(user: InsertUser): Promise<User>;
  createSmsSubscriber(subscriber: InsertSmsSubscriber): Promise<SmsSubscriber>;
  getSmsSubscriberByPhone(phone: string): Promise<SmsSubscriber | undefined>;
  updateSmsSubscriber(id: string, updates: Partial<SmsSubscriber>): Promise<SmsSubscriber | undefined>;
  getActiveSmsSubscribers(): Promise<SmsSubscriber[]>;
  getSubscribersByRoute(route: string): Promise<SmsSubscriber[]>;
  deleteSmsSubscriber(id: string): Promise<void>;
}

export class DatabaseStorage implements IStorage {
  async getUser(id: string): Promise<User | undefined> {
    const [user] = await db.select().from(users).where(eq(users.id, id));
    return user;
  }

  async getUserByUsername(username: string): Promise<User | undefined> {
    const [user] = await db.select().from(users).where(eq(users.username, username));
    return user;
  }

  async createUser(insertUser: InsertUser): Promise<User> {
    const [user] = await db.insert(users).values(insertUser).returning();
    return user;
  }

  async createSmsSubscriber(subscriber: InsertSmsSubscriber): Promise<SmsSubscriber> {
    const [sub] = await db.insert(smsSubscribers).values(subscriber).returning();
    return sub;
  }

  async getSmsSubscriberByPhone(phone: string): Promise<SmsSubscriber | undefined> {
    const [sub] = await db.select().from(smsSubscribers).where(eq(smsSubscribers.phone, phone));
    return sub;
  }

  async updateSmsSubscriber(id: string, updates: Partial<SmsSubscriber>): Promise<SmsSubscriber | undefined> {
    const [sub] = await db.update(smsSubscribers).set(updates).where(eq(smsSubscribers.id, id)).returning();
    return sub;
  }

  async getActiveSmsSubscribers(): Promise<SmsSubscriber[]> {
    return db.select().from(smsSubscribers).where(eq(smsSubscribers.active, true));
  }

  async getSubscribersByRoute(route: string): Promise<SmsSubscriber[]> {
    const all = await this.getActiveSmsSubscribers();
    return all.filter(s => s.routes.includes(route));
  }

  async deleteSmsSubscriber(id: string): Promise<void> {
    await db.delete(smsSubscribers).where(eq(smsSubscribers.id, id));
  }
}

export const storage = new DatabaseStorage();
