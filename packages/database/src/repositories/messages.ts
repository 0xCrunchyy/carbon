import { eq, desc, and, sql, max } from 'drizzle-orm';
import type { DatabaseClient } from '../client';
import { messages, toolCalls, attachments, type NewMessage, type Message, type NewToolCall, type ToolCall, type NewAttachment, type Attachment } from '../schema';

export function createMessagesRepository(client: DatabaseClient) {
  const { db } = client;

  return {
    // Create a new message
    async create(data: Omit<NewMessage, 'sequenceNumber'>): Promise<Message> {
      // Get next sequence number for this conversation
      const seqResults = await db
        .select({ maxSeq: max(messages.sequenceNumber) })
        .from(messages)
        .where(eq(messages.conversationId, data.conversationId));

      const maxSeq = seqResults[0]?.maxSeq ?? -1;
      const sequenceNumber = maxSeq + 1;

      const results = await db
        .insert(messages)
        .values({ ...data, sequenceNumber })
        .returning();

      if (!results[0]) {
        throw new Error('Failed to create message');
      }
      return results[0];
    },

    // Get message by ID
    async getById(id: string): Promise<Message | undefined> {
      const results = await db.select().from(messages).where(eq(messages.id, id));
      return results[0];
    },

    // Get messages for a conversation
    async getByConversation(conversationId: string): Promise<Message[]> {
      return db
        .select()
        .from(messages)
        .where(eq(messages.conversationId, conversationId))
        .orderBy(messages.sequenceNumber);
    },

    // Update message
    async update(id: string, data: Partial<NewMessage>): Promise<Message | undefined> {
      const results = await db
        .update(messages)
        .set(data)
        .where(eq(messages.id, id))
        .returning();
      return results[0];
    },

    // Delete message
    async delete(id: string): Promise<void> {
      await db.delete(messages).where(eq(messages.id, id));
    },

    // Get last message in a conversation
    async getLastMessage(conversationId: string): Promise<Message | undefined> {
      const results = await db
        .select()
        .from(messages)
        .where(eq(messages.conversationId, conversationId))
        .orderBy(desc(messages.sequenceNumber))
        .limit(1);
      return results[0];
    },

    // Add tool call to a message
    async addToolCall(data: NewToolCall): Promise<ToolCall> {
      const results = await db.insert(toolCalls).values(data).returning();
      if (!results[0]) {
        throw new Error('Failed to add tool call');
      }
      return results[0];
    },

    // Update tool call
    async updateToolCall(id: string, data: Partial<NewToolCall>): Promise<ToolCall | undefined> {
      const results = await db
        .update(toolCalls)
        .set(data)
        .where(eq(toolCalls.id, id))
        .returning();
      return results[0];
    },

    // Get tool calls for a message
    async getToolCalls(messageId: string): Promise<ToolCall[]> {
      return db
        .select()
        .from(toolCalls)
        .where(eq(toolCalls.messageId, messageId))
        .orderBy(toolCalls.sequenceNumber);
    },

    // Add attachment to a message
    async addAttachment(data: NewAttachment): Promise<Attachment> {
      const results = await db.insert(attachments).values(data).returning();
      if (!results[0]) {
        throw new Error('Failed to add attachment');
      }
      return results[0];
    },

    // Get attachments for a message
    async getAttachments(messageId: string): Promise<Attachment[]> {
      return db.select().from(attachments).where(eq(attachments.messageId, messageId));
    },

    // Get message with all related data
    async getWithRelations(id: string): Promise<{
      message: Message;
      toolCalls: ToolCall[];
      attachments: Attachment[];
    } | undefined> {
      const results = await db.select().from(messages).where(eq(messages.id, id));
      const message = results[0];
      if (!message) return undefined;

      const [messageToolCalls, messageAttachments] = await Promise.all([
        db.select().from(toolCalls).where(eq(toolCalls.messageId, id)).orderBy(toolCalls.sequenceNumber),
        db.select().from(attachments).where(eq(attachments.messageId, id)),
      ]);

      return {
        message,
        toolCalls: messageToolCalls,
        attachments: messageAttachments,
      };
    },
  };
}
