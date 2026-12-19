import { ChannelType, ForumChannel } from 'discord.js';
import { GetForumChannelsSchema, CreateForumPostSchema, GetForumPostSchema, ListForumThreadsSchema, ReplyToForumSchema, DeleteForumPostSchema, GetForumTagsSchema, SetForumTagsSchema, UpdateForumPostSchema } from '../schemas.js';
import { ToolHandler } from './types.js';
import { handleDiscordError } from "../errorHandler.js";

// Resolve applied forum-tag IDs to { id, name } using the parent forum's available tags.
type ResolvedForumTag = { id: string; name: string | null };

function resolveAppliedTags(
  appliedTagIds: readonly string[] | null | undefined,
  availableTags: readonly { id: string; name: string }[]
): ResolvedForumTag[] {
  return (appliedTagIds ?? []).map((id) => {
    const match = availableTags.find((tag) => tag.id === id);
    return { id, name: match ? match.name : null };
  });
}

// Only threads inside a forum or media channel can be pinned to the top of their parent.
function isPinnableThreadParent(parentType: ChannelType | undefined): boolean {
  return parentType === ChannelType.GuildForum || parentType === ChannelType.GuildMedia;
}

export const getForumChannelsHandler: ToolHandler = async (args, { client }) => {
  const { guildId } = GetForumChannelsSchema.parse(args);
  
  try {
    if (!client.isReady()) {
      return {
        content: [{ type: "text", text: "Discord client not logged in." }],
        isError: true
      };
    }

    const guild = await client.guilds.fetch(guildId);
    if (!guild) {
      return {
        content: [{ type: "text", text: `Cannot find guild with ID: ${guildId}` }],
        isError: true
      };
    }

    // Fetch all channels from the guild
    const channels = await guild.channels.fetch();
    
    // Filter to get only forum channels
    const forumChannels = channels.filter(channel => channel?.type === ChannelType.GuildForum);
    
    if (forumChannels.size === 0) {
      return {
        content: [{ type: "text", text: `No forum channels found in guild: ${guild.name}` }]
      };
    }

    // Format forum channels information
    const forumInfo = forumChannels.map(channel => ({
      id: channel.id,
      name: channel.name,
      topic: channel.topic || "No topic set"
    }));

    return {
      content: [{ type: "text", text: JSON.stringify(forumInfo, null, 2) }]
    };
  } catch (error) {
    return handleDiscordError(error);
  }
};

export const createForumPostHandler: ToolHandler = async (args, { client }) => {
  const { forumChannelId, title, content, tags, pinned } = CreateForumPostSchema.parse(args);
  
  try {
    if (!client.isReady()) {
      return {
        content: [{ type: "text", text: "Discord client not logged in." }],
        isError: true
      };
    }

    const channel = await client.channels.fetch(forumChannelId);
    if (!channel || channel.type !== ChannelType.GuildForum) {
      return {
        content: [{ type: "text", text: `Channel ID ${forumChannelId} is not a forum channel.` }],
        isError: true
      };
    }

    const forumChannel = channel as ForumChannel;
    
    // Get available tags in the forum
    const availableTags = forumChannel.availableTags;
    const selectedTagIds: string[] = [];
    const unknownTags: string[] = [];

    // Resolve like discord_update_forum_post, and refuse an unknown tag before the post exists.
    for (const tagInput of tags ?? []) {
      const tag = availableTags.find(t => t.name === tagInput) ?? availableTags.find(t => t.id === tagInput);
      if (!tag) {
        unknownTags.push(tagInput);
      } else if (!selectedTagIds.includes(tag.id)) {
        selectedTagIds.push(tag.id);
      }
    }
    if (unknownTags.length > 0) {
      const validNames = availableTags.map(t => t.name).join(', ');
      return {
        content: [{ type: "text", text: `Unknown tag(s): ${unknownTags.join(', ')}. Available tags: ${validNames}` }],
        isError: true
      };
    }

    // Create the forum post
    const thread = await forumChannel.threads.create({
      name: title,
      message: {
        content: content
      },
      appliedTags: selectedTagIds.length > 0 ? selectedTagIds : undefined
    });

    // Pinning is a separate API call, so report it separately: the post exists
    // either way and the caller needs to know if only the pin failed.
    if (pinned) {
      try {
        await thread.pin();
      } catch (pinError) {
        return {
          content: [{
            type: "text",
            text: `Created forum post "${title}" with ID: ${thread.id}, but failed to pin it: ${String(pinError)}`
          }],
          isError: true
        };
      }
    }

    return {
      content: [{ 
        type: "text", 
        text: `Successfully created ${pinned ? 'pinned ' : ''}forum post "${title}" with ID: ${thread.id}` 
      }]
    };
  } catch (error) {
    return handleDiscordError(error);
  }
};

export const getForumPostHandler: ToolHandler = async (args, { client }) => {
  const { threadId } = GetForumPostSchema.parse(args);
  
  try {
    if (!client.isReady()) {
      return {
        content: [{ type: "text", text: "Discord client not logged in." }],
        isError: true
      };
    }

    const thread = await client.channels.fetch(threadId);
    if (!thread || !(thread.isThread())) {
      return {
        content: [{ type: "text", text: `Cannot find thread with ID: ${threadId}` }],
        isError: true
      };
    }

    // Get messages from the thread
    const messages = await thread.messages.fetch({ limit: 10 });

    // Resolve applied tags (forum posts only) to { id, name }
    const parent = thread.parent;
    const availableTags = parent && parent.type === ChannelType.GuildForum
      ? (parent as ForumChannel).availableTags
      : [];

    const threadDetails = {
      id: thread.id,
      name: thread.name,
      parentId: thread.parentId,
      messageCount: messages.size,
      createdAt: thread.createdAt,
      appliedTags: resolveAppliedTags(thread.appliedTags, availableTags),
      messages: messages.map(msg => ({
        id: msg.id,
        content: msg.content,
        author: msg.author.tag,
        createdAt: msg.createdAt
      }))
    };

    return {
      content: [{ type: "text", text: JSON.stringify(threadDetails, null, 2) }]
    };
  } catch (error) {
    return handleDiscordError(error);
  }
};

export const listForumThreadsHandler: ToolHandler = async (args, { client }) => {
  const { forumChannelId, includeArchived, limit } = ListForumThreadsSchema.parse(args);

  try {
    if (!client.isReady()) {
      return {
        content: [{ type: "text", text: "Discord client not logged in." }],
        isError: true
      };
    }

    const channel = await client.channels.fetch(forumChannelId);
    if (!channel || channel.type !== ChannelType.GuildForum) {
      return {
        content: [{ type: "text", text: `Channel ID ${forumChannelId} is not a forum channel.` }],
        isError: true
      };
    }

    const forumChannel = channel as ForumChannel;

    // Fetch active threads
    const activeThreads = await forumChannel.threads.fetchActive();

    // Fetch archived threads if requested
    let archivedThreads: typeof activeThreads | null = null;
    if (includeArchived) {
      archivedThreads = await forumChannel.threads.fetchArchived({ limit: limit });
    }

    // Combine and format thread information
    const threads: Array<{
      id: string;
      name: string;
      createdAt: Date | null;
      archived: boolean;
      locked: boolean;
      messageCount: number | null;
      ownerId: string | null;
      appliedTags: ResolvedForumTag[];
    }> = [];

    // Add active threads
    activeThreads.threads.forEach(thread => {
      threads.push({
        id: thread.id,
        name: thread.name,
        createdAt: thread.createdAt,
        archived: thread.archived || false,
        locked: thread.locked || false,
        messageCount: thread.messageCount,
        ownerId: thread.ownerId,
        appliedTags: resolveAppliedTags(thread.appliedTags, forumChannel.availableTags)
      });
    });

    // Add archived threads if fetched
    if (archivedThreads) {
      archivedThreads.threads.forEach(thread => {
        // Avoid duplicates
        if (!threads.find(t => t.id === thread.id)) {
          threads.push({
            id: thread.id,
            name: thread.name,
            createdAt: thread.createdAt,
            archived: thread.archived || false,
            locked: thread.locked || false,
            messageCount: thread.messageCount,
            ownerId: thread.ownerId,
            appliedTags: resolveAppliedTags(thread.appliedTags, forumChannel.availableTags)
          });
        }
      });
    }

    // Sort by creation date (newest first)
    threads.sort((a, b) => {
      if (!a.createdAt || !b.createdAt) return 0;
      return b.createdAt.getTime() - a.createdAt.getTime();
    });

    return {
      content: [{
        type: "text",
        text: JSON.stringify({
          forumChannelId,
          totalThreads: threads.length,
          threads
        }, null, 2)
      }]
    };
  } catch (error) {
    return handleDiscordError(error);
  }
};

export const replyToForumHandler: ToolHandler = async (args, { client }) => {
  const { threadId, message } = ReplyToForumSchema.parse(args);
  
  try {
    if (!client.isReady()) {
      return {
        content: [{ type: "text", text: "Discord client not logged in." }],
        isError: true
      };
    }

    const thread = await client.channels.fetch(threadId);
    if (!thread || !(thread.isThread())) {
      return {
        content: [{ type: "text", text: `Cannot find thread with ID: ${threadId}` }],
        isError: true
      };
    }

    if (!('send' in thread)) {
      return {
        content: [{ type: "text", text: `This thread does not support sending messages` }],
        isError: true
      };
    }

    // Send the reply
    const sentMessage = await thread.send(message);

    return {
      content: [{ 
        type: "text", 
        text: `Successfully replied to forum post. Message ID: ${sentMessage.id}` 
      }]
    };
  } catch (error) {
    return handleDiscordError(error);
  }
};

export const deleteForumPostHandler: ToolHandler = async (args, { client }) => {
  const { threadId, reason } = DeleteForumPostSchema.parse(args);

  try {
    if (!client.isReady()) {
      return {
        content: [{ type: "text", text: "Discord client not logged in." }],
        isError: true
      };
    }

    const thread = await client.channels.fetch(threadId);
    if (!thread || !thread.isThread()) {
      return {
        content: [{ type: "text", text: `Cannot find forum post/thread with ID: ${threadId}` }],
        isError: true
      };
    }

    // Delete the forum post/thread
    await thread.delete(reason || "Forum post deleted via API");

    return {
      content: [{
        type: "text",
        text: `Successfully deleted forum post/thread with ID: ${threadId}`
      }]
    };
  } catch (error) {
    return handleDiscordError(error);
  }
};

export const getForumTagsHandler: ToolHandler = async (args, { client }) => {
  const { forumChannelId } = GetForumTagsSchema.parse(args);

  try {
    if (!client.isReady()) {
      return {
        content: [{ type: "text", text: "Discord client not logged in." }],
        isError: true
      };
    }

    const channel = await client.channels.fetch(forumChannelId);
    if (!channel || channel.type !== ChannelType.GuildForum) {
      return {
        content: [{ type: "text", text: `Channel ID ${forumChannelId} is not a forum channel.` }],
        isError: true
      };
    }

    const forumChannel = channel as ForumChannel;
    const tags = forumChannel.availableTags.map(tag => ({
      id: tag.id,
      name: tag.name,
      moderated: tag.moderated,
      emoji: tag.emoji ? (tag.emoji.name || tag.emoji.id) : null
    }));

    return {
      content: [{ type: "text", text: JSON.stringify(tags, null, 2) }]
    };
  } catch (error) {
    return handleDiscordError(error);
  }
};

export const setForumTagsHandler: ToolHandler = async (args, { client }) => {
  const { forumChannelId, tags } = SetForumTagsSchema.parse(args);

  try {
    if (!client.isReady()) {
      return {
        content: [{ type: "text", text: "Discord client not logged in." }],
        isError: true
      };
    }

    const channel = await client.channels.fetch(forumChannelId);
    if (!channel || channel.type !== ChannelType.GuildForum) {
      return {
        content: [{ type: "text", text: `Channel ID ${forumChannelId} is not a forum channel.` }],
        isError: true
      };
    }

    const forumChannel = channel as ForumChannel;
    const existingIds = new Map(forumChannel.availableTags.map(tag => [tag.name, tag.id]));
    const newTags = tags.map(tag => ({
      id: existingIds.get(tag.name),
      name: tag.name,
      moderated: tag.moderated ?? false,
      emoji: tag.emoji ? { name: tag.emoji } : null
    }));

    await forumChannel.setAvailableTags(newTags as any);

    return {
      content: [{
        type: "text",
        text: `Successfully set ${tags.length} tag(s) on forum channel ${forumChannelId}: ${tags.map(t => t.name).join(', ')}`
      }]
    };
  } catch (error) {
    return handleDiscordError(error);
  }
};

export const updateForumPostHandler: ToolHandler = async (args, { client }) => {
  const { threadId, name, tags, archived, locked, pinned } = UpdateForumPostSchema.parse(args);

  try {
    if (!client.isReady()) {
      return {
        content: [{ type: "text", text: "Discord client not logged in." }],
        isError: true
      };
    }

    const thread = await client.channels.fetch(threadId);
    if (!thread || !thread.isThread()) {
      return {
        content: [{ type: "text", text: `Cannot find thread with ID: ${threadId}` }],
        isError: true
      };
    }

    const editOptions: any = {};
    if (name !== undefined) editOptions.name = name;
    if (archived !== undefined) editOptions.archived = archived;
    if (locked !== undefined) editOptions.locked = locked;

    // Resolve tag names to IDs if tags are provided
    if (tags !== undefined) {
      const parent = thread.parent;
      if (parent && parent.type === ChannelType.GuildForum) {
        const forumChannel = parent as ForumChannel;
        const availableTags = forumChannel.availableTags;
        const resolved: string[] = [];
        const invalid: string[] = [];
        for (const tagInput of tags) {
          const byName = availableTags.find(t => t.name === tagInput);
          if (byName) { resolved.push(byName.id); continue; }
          const byId = availableTags.find(t => t.id === tagInput);
          if (byId) { resolved.push(byId.id); continue; }
          invalid.push(tagInput);
        }
        if (invalid.length > 0) {
          const validNames = availableTags.map(t => t.name).join(', ');
          return {
            content: [{ type: "text", text: `Unknown tag(s): ${invalid.join(', ')}. Available tags: ${validNames}` }],
            isError: true
          };
        }
        editOptions.appliedTags = resolved;
      } else {
        return {
          content: [{ type: "text", text: `Thread's parent channel is not a forum channel. Tags can only be applied to forum posts.` }],
          isError: true
        };
      }
    }

    if (pinned !== undefined && !isPinnableThreadParent(thread.parent?.type)) {
      return {
        content: [{ type: "text", text: `Thread's parent channel is not a forum channel. Only forum posts can be pinned to the top of their channel; use discord_pin_message to pin a message instead.` }],
        isError: true
      };
    }

    // A pin-only update has nothing to PATCH, so skip the needless edit call.
    if (Object.keys(editOptions).length > 0) {
      await thread.edit(editOptions);
    }

    if (pinned !== undefined) {
      if (pinned) {
        await thread.pin();
      } else {
        await thread.unpin();
      }
    }

    const changes: string[] = [];
    if (name !== undefined) changes.push(`name → "${name}"`);
    if (tags !== undefined) changes.push(`tags → [${tags.join(', ')}]`);
    if (archived !== undefined) changes.push(`archived → ${archived}`);
    if (locked !== undefined) changes.push(`locked → ${locked}`);
    if (pinned !== undefined) changes.push(`pinned → ${pinned}`);

    return {
      content: [{
        type: "text",
        text: `Successfully updated forum post ${threadId}: ${changes.join(', ')}`
      }]
    };
  } catch (error) {
    return handleDiscordError(error);
  }
};