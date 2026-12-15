import { SendMessageSchema, EditMessageSchema, ForwardMessageSchema } from '../schemas.js';
import { ToolHandler } from './types.js';
import { handleDiscordError } from "../errorHandler.js";
import { assertAttachmentUrlAllowed, decodeAttachmentData, readAttachmentFile } from "./attachment-security.js";

export const sendMessageHandler: ToolHandler = async (args, { client }) => {
  const { channelId, message, replyToMessageId, embeds, attachments } = SendMessageSchema.parse(args);
  
  try {
    if (!client.isReady()) {
      return {
        content: [{ type: "text", text: "Discord client not logged in." }],
        isError: true
      };
    }

    const channel = await client.channels.fetch(channelId);
    if (!channel || !channel.isTextBased()) {
      return {
        content: [{ type: "text", text: `Cannot find text channel ID: ${channelId}` }],
        isError: true
      };
    }

    // Ensure channel is text-based and can send messages
    if ('send' in channel) {
      // Build message options
      const messageOptions: any = {};
      
      // If replyToMessageId is provided, verify the message exists and add reply option
      if (replyToMessageId) {
        if ('messages' in channel) {
          try {
            // Verify the message exists
            await channel.messages.fetch(replyToMessageId);
            messageOptions.reply = { messageReference: replyToMessageId };
          } catch (error) {
            return {
              content: [{ type: "text", text: `Cannot find message with ID: ${replyToMessageId} in channel ${channelId}` }],
              isError: true
            };
          }
        } else {
          return {
            content: [{ type: "text", text: `This channel type does not support message replies` }],
            isError: true
          };
        }
      }
      
      // Set the message content
      messageOptions.content = message;

      // Attach embeds (plain APIEmbed objects are accepted by discord.js as-is)
      if (embeds && embeds.length > 0) {
        messageOptions.embeds = embeds;
      }

      // Upload files: discord.js accepts a URL string or a Buffer as attachment source.
      // URL hosts and local directories are allowlisted (see attachment-security).
      if (attachments && attachments.length > 0) {
        messageOptions.files = await Promise.all(attachments.map(async a => {
          let attachment: string | Buffer;
          if (a.path) {
            attachment = await readAttachmentFile(a.path);
          } else if (a.data) {
            attachment = decodeAttachmentData(a.data);
          } else {
            assertAttachmentUrlAllowed(a.url!);
            attachment = a.url!;
          }
          return {
            attachment,
            name: a.name,
            ...(a.description ? { description: a.description } : {})
          };
        }));
      }

      const sent = await channel.send(messageOptions);
      // Expose the sent message so callers can link to it or edit it later
      const idSuffix = sent?.id
        ? ` (message ID: ${sent.id}${sent.url ? `, URL: ${sent.url}` : ""})`
        : "";

      const responseText = replyToMessageId
        ? `Message successfully sent to channel ID: ${channelId} as a reply to message ID: ${replyToMessageId}${idSuffix}`
        : `Message successfully sent to channel ID: ${channelId}${idSuffix}`;
      
      return {
        content: [{ type: "text", text: responseText }]
      };
    } else {
      return {
        content: [{ type: "text", text: `This channel type does not support sending messages` }],
        isError: true
      };
    }
  } catch (error) {
    return handleDiscordError(error);
  }
};

export const editMessageHandler: ToolHandler = async (args, { client }) => {
  const { channelId, messageId, content } = EditMessageSchema.parse(args);

  try {
    if (!client.isReady()) {
      return {
        content: [{ type: "text", text: "Discord client not logged in." }],
        isError: true
      };
    }

    const channel = await client.channels.fetch(channelId);
    if (!channel || !channel.isTextBased()) {
      return {
        content: [{ type: "text", text: `Cannot find text channel ID: ${channelId}` }],
        isError: true
      };
    }

    if (!('messages' in channel)) {
      return {
        content: [{ type: "text", text: `This channel type does not support message editing` }],
        isError: true
      };
    }

    const message = await channel.messages.fetch(messageId);
    if (!message) {
      return {
        content: [{ type: "text", text: `Cannot find message with ID: ${messageId}` }],
        isError: true
      };
    }

    if (message.author.id !== client.user?.id) {
      return {
        content: [{ type: "text", text: `Cannot edit message: only messages sent by the bot can be edited` }],
        isError: true
      };
    }

    await message.edit(content);

    return {
      content: [{ type: "text", text: `Successfully edited message ${messageId} in channel ${channelId}` }]
    };
  } catch (error) {
    return handleDiscordError(error);
  }
};

export const forwardMessageHandler: ToolHandler = async (args, { client }) => {
  const { sourceChannelId, messageId, targetChannelId } = ForwardMessageSchema.parse(args);

  try {
    if (!client.isReady()) {
      return {
        content: [{ type: "text", text: "Discord client not logged in." }],
        isError: true
      };
    }

    const source = await client.channels.fetch(sourceChannelId);
    if (!source || !source.isTextBased() || !('messages' in source)) {
      return {
        content: [{ type: "text", text: `Cannot find text channel ID: ${sourceChannelId}` }],
        isError: true
      };
    }

    const target = await client.channels.fetch(targetChannelId);
    if (!target || !target.isTextBased() || !('send' in target)) {
      return {
        content: [{ type: "text", text: `Cannot send to channel ID: ${targetChannelId}` }],
        isError: true
      };
    }

    const message = await source.messages.fetch(messageId);
    // target is text-based with send; PartialGroupDMChannel has no send so it is excluded
    const sent = await message.forward(target);
    const urlSuffix = sent?.url ? `, URL: ${sent.url}` : "";

    return {
      content: [{ type: "text", text: `Message ${messageId} forwarded to channel ${targetChannelId} (new message ID: ${sent.id}${urlSuffix})` }]
    };
  } catch (error) {
    return handleDiscordError(error);
  }
};
