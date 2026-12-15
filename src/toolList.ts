export const toolList = [
  {
    name: "discord_create_category",
    description: "Creates a new category in a Discord server.",
    inputSchema: {
      type: "object",
      properties: {
        guildId: { type: "string" },
        name: { type: "string" },
        position: { type: "number" },
        reason: { type: "string" }
      },
      required: ["guildId", "name"]
    }
  },
  {
    name: "discord_edit_category",
    description: "Edits an existing Discord category (name and position).",
    inputSchema: {
      type: "object",
      properties: {
        categoryId: { type: "string" },
        name: { type: "string" },
        position: { type: "number" },
        reason: { type: "string" }
      },
      required: ["categoryId"]
    }
  },
  {
    name: "discord_delete_category",
    description: "Deletes a Discord category by ID.",
    inputSchema: {
      type: "object",
      properties: {
        categoryId: { type: "string" },
        reason: { type: "string" }
      },
      required: ["categoryId"]
    }
  },
  {
    name: "discord_login",
    description: "Logs in to Discord using the configured token",
    inputSchema: {
      type: "object",
      properties: {
        token: { type: "string" }
      },
      required: []
    }
  },
  {
    name: "discord_send",
    description: "Sends a message to a specified Discord text channel. Optionally reply to another message by providing its message ID, and/or attach up to 10 embeds and up to 10 files (images etc.). Returns the sent message ID and URL.",
    inputSchema: {
      type: "object",
      properties: {
        channelId: { type: "string" },
        message: { type: "string", description: "The content of the message to send (may be empty when embeds or attachments are supplied)." },
        replyToMessageId: { type: "string", description: "The ID of the message to reply to, if any." },
        embeds: {
          type: "array",
          maxItems: 10,
          description: "Up to 10 embeds to attach to the message.",
          items: {
            type: "object",
            description: "A Discord embed: title, description, url, color, fields, footer, author and timestamp.",
            properties: {
              title: { type: "string", maxLength: 256, description: "Embed title (max 256 characters)." },
              description: { type: "string", maxLength: 4096, description: "Embed body, supports Discord markdown (max 4096 characters)." },
              url: { type: "string", format: "uri", description: "URL the title links to." },
              color: { type: "number", minimum: 0, maximum: 16777215, description: "Left border colour as an integer (e.g. 0x2ECC71 = 3066993)." },
              fields: {
                type: "array",
                maxItems: 25,
                description: "Up to 25 fields.",
                items: {
                  type: "object",
                  properties: {
                    name: { type: "string", maxLength: 256, description: "Field title (max 256 characters)." },
                    value: { type: "string", maxLength: 1024, description: "Field text (max 1024 characters)." },
                    inline: { type: "boolean", description: "Display the field inline with the previous one." }
                  },
                  required: ["name", "value"]
                }
              },
              footer: {
                type: "object",
                properties: { text: { type: "string", maxLength: 2048, description: "Footer text (max 2048 characters)." } },
                required: ["text"]
              },
              author: {
                type: "object",
                properties: {
                  name: { type: "string", maxLength: 256, description: "Author name (max 256 characters)." },
                  url: { type: "string", format: "uri", description: "URL the author name links to." }
                },
                required: ["name"]
              },
              timestamp: { type: "string", description: "ISO 8601 timestamp shown in the footer." }
            }
          }
        },
        attachments: {
          type: "array",
          maxItems: 10,
          description: "Up to 10 files (e.g. images) to upload with the message. Each needs a name and exactly one of url (official Discord CDNs plus optional custom hosts), data (base64) or path (local file, only inside DISCORD_ATTACHMENT_ALLOWED_DIRS). data and path are capped by DISCORD_ATTACHMENT_MAX_MB, default 25.",
          items: {
            type: "object",
            properties: {
              name: { type: "string", description: "File name including extension, e.g. chart.png" },
              url: { type: "string", format: "uri", description: "https URL of the file; downloaded and re-uploaded. Official Discord CDNs are allowed by default; add custom hosts with DISCORD_ATTACHMENT_ALLOWED_HOSTS" },
              data: { type: "string", description: "Base64-encoded file content (decoded size capped by DISCORD_ATTACHMENT_MAX_MB, default 25 MiB; 0 disables)" },
              path: { type: "string", description: "Absolute path of a file on the machine running the server. Disabled unless the file is inside a directory listed in DISCORD_ATTACHMENT_ALLOWED_DIRS; same size cap as data" },
              description: { type: "string", maxLength: 1024, description: "Alt text for the attachment" }
            },
            required: ["name"]
          }
        }
      },
      required: ["channelId", "message"]
    }
  },
  {
    name: "discord_get_forum_channels",
    description: "Lists all forum channels in a specified Discord server (guild)",
    inputSchema: {
      type: "object",
      properties: {
        guildId: { type: "string" }
      },
      required: ["guildId"]
    }
  },
  {
    name: "discord_create_forum_post",
    description: "Creates a new post in a Discord forum channel with optional tags",
    inputSchema: {
      type: "object",
      properties: {
        forumChannelId: { type: "string" },
        title: { type: "string" },
        content: { type: "string" },
        tags: {
          type: "array",
          items: { type: "string" }
        },
        pinned: { type: "boolean", description: "Pin the post to the top of the forum channel after creating it" }
      },
      required: ["forumChannelId", "title", "content"]
    }
  },
  {
    name: "discord_get_forum_post",
    description: "Retrieves details about a forum post including its messages",
    inputSchema: {
      type: "object",
      properties: {
        threadId: { type: "string" }
      },
      required: ["threadId"]
    }
  },
  {
    name: "discord_list_forum_threads",
    description: "Lists all threads (posts) in a Discord forum channel, including both active and archived threads",
    inputSchema: {
      type: "object",
      properties: {
        forumChannelId: { type: "string", description: "The ID of the forum channel to list threads from" },
        includeArchived: { type: "boolean", description: "Whether to include archived threads (default: true)", default: true },
        limit: { type: "number", description: "Maximum number of archived threads to fetch (default: 100, max: 100)", minimum: 1, maximum: 100, default: 100 }
      },
      required: ["forumChannelId"]
    }
  },
  {
    name: "discord_reply_to_forum",
    description: "Adds a reply to an existing forum post or thread",
    inputSchema: {
      type: "object",
      properties: {
        threadId: { type: "string" },
        message: { type: "string" }
      },
      required: ["threadId", "message"]
    }
  },
  {
    name: "discord_create_text_channel",
    description: "Creates a new text channel in a Discord server with an optional topic and parent category",
    inputSchema: {
      type: "object",
      properties: {
        guildId: { type: "string" },
        channelName: { type: "string" },
        topic: { type: "string" },
        categoryId: { type: "string", description: "Parent category ID to place the channel under" }
      },
      required: ["guildId", "channelName"]
    }
  },
  {
    name: "discord_create_forum_channel",
    description: "Creates a new forum channel in a Discord server, optionally under a category",
    inputSchema: {
      type: "object",
      properties: {
        guildId: { type: "string" },
        name: { type: "string" },
        topic: { type: "string", description: "The forum channel guidelines/description" },
        categoryId: { type: "string", description: "The ID of the parent category to create the channel under" }
      },
      required: ["guildId", "name"]
    }
  },
  {
    name: "discord_edit_channel",
    description: "Edits a Discord channel's name, topic, parent category, or position",
    inputSchema: {
      type: "object",
      properties: {
        channelId: { type: "string", description: "The ID of the channel to edit" },
        name: { type: "string", description: "New name for the channel" },
        topic: { type: "string", description: "New topic for the channel" },
        parentId: { type: "string", description: "The ID of a category to move the channel under" },
        position: { type: "number", description: "New position of the channel in the list" },
        reason: { type: "string", description: "Reason for editing (shown in audit log)" }
      },
      required: ["channelId"]
    }
  },
  {
    name: "discord_delete_channel",
    description: "Deletes a Discord channel with an optional reason",
    inputSchema: {
      type: "object",
      properties: {
        channelId: { type: "string" },
        reason: { type: "string" }
      },
      required: ["channelId"]
    }
  },
  {
    name: "discord_read_messages",
    description: "Retrieves messages from a Discord text channel. Supports date-based filtering via before/after/around params (accepts snowflake IDs or ISO 8601 dates). Each message includes its jump URL, webhook ID (when posted through a webhook), the full embed content (author/footer/image/thumbnail/fields) and the attachments (name, url, contentType, size). embeds and attachments are arrays (use .length for the former count).",
    inputSchema: {
      type: "object",
      properties: {
        channelId: { type: "string" },
        limit: {
          type: "number",
          minimum: 1,
          maximum: 100,
          default: 50
        },
        before: { type: "string", description: "Snowflake ID or ISO 8601 date (e.g. '2025-03-01T00:00:00Z'). Get messages before this point." },
        after: { type: "string", description: "Snowflake ID or ISO 8601 date (e.g. '2025-03-01T00:00:00Z'). Get messages after this point." },
        around: { type: "string", description: "Snowflake ID or ISO 8601 date (e.g. '2025-03-01T00:00:00Z'). Get messages around this point." }
      },
      required: ["channelId"]
    }
  },
  {
    name: "discord_get_server_info",
    description: "Retrieves detailed information about a Discord server including channels and member count",
    inputSchema: {
      type: "object",
      properties: {
        guildId: { type: "string" }
      },
      required: ["guildId"]
    }
  },
  {
    name: "discord_add_reaction",
    description: "Adds an emoji reaction to a specific Discord message",
    inputSchema: {
      type: "object",
      properties: {
        channelId: { type: "string" },
        messageId: { type: "string" },
        emoji: { type: "string" }
      },
      required: ["channelId", "messageId", "emoji"]
    }
  },
  {
    name: "discord_add_multiple_reactions",
    description: "Adds multiple emoji reactions to a Discord message at once",
    inputSchema: {
      type: "object",
      properties: {
        channelId: { type: "string" },
        messageId: { type: "string" },
        emojis: {
          type: "array",
          items: { type: "string" }
        }
      },
      required: ["channelId", "messageId", "emojis"]
    }
  },
  {
    name: "discord_remove_reaction",
    description: "Removes a specific emoji reaction from a Discord message",
    inputSchema: {
      type: "object",
      properties: {
        channelId: { type: "string" },
        messageId: { type: "string" },
        emoji: { type: "string" },
        userId: { type: "string" }
      },
      required: ["channelId", "messageId", "emoji"]
    }
  },
  {
    name: "discord_get_reaction_users",
    description: "Lists the users who reacted with a specific emoji to a Discord message. Uses REST fetch and does not require Gateway intents. Returns up to 100 users per call.",
    inputSchema: {
      type: "object",
      properties: {
        channelId: { type: "string" },
        messageId: { type: "string" },
        emoji: { type: "string", description: "Unicode emoji name (e.g. '🟢') or custom emoji name." },
        limit: {
          type: "number",
          minimum: 1,
          maximum: 100,
          default: 100
        }
      },
      required: ["channelId", "messageId", "emoji"]
    }
  },
  {
    name: "discord_delete_forum_post",
    description: "Deletes a forum post or thread with an optional reason",
    inputSchema: {
      type: "object",
      properties: {
        threadId: { type: "string" },
        reason: { type: "string" }
      },
      required: ["threadId"]
    }
  },
  {
    name: "discord_get_forum_tags",
    description: "Gets all available tags for a Discord forum channel, including tag IDs, names, and emoji",
    inputSchema: {
      type: "object",
      properties: {
        forumChannelId: { type: "string", description: "The ID of the forum channel to get tags from" }
      },
      required: ["forumChannelId"]
    }
  },
  {
    name: "discord_set_forum_tags",
    description: "Sets the available tags for a Discord forum channel. Replaces all existing tags.",
    inputSchema: {
      type: "object",
      properties: {
        forumChannelId: { type: "string", description: "The ID of the forum channel to set tags on" },
        tags: {
          type: "array",
          description: "Array of tag objects to set on the forum channel",
          items: {
            type: "object",
            properties: {
              name: { type: "string", description: "Tag name" },
              emoji: { type: "string", description: "Unicode emoji for the tag (e.g. '🔬')" },
              moderated: { type: "boolean", description: "Whether only moderators can apply this tag (default: false)" }
            },
            required: ["name"]
          }
        }
      },
      required: ["forumChannelId", "tags"]
    }
  },
  {
    name: "discord_update_forum_post",
    description: "Updates a forum post's title, applied tags, archived status, locked status, or pinned status. Tags can be specified by name or ID.",
    inputSchema: {
      type: "object",
      properties: {
        threadId: { type: "string", description: "The ID of the forum post/thread to update" },
        name: { type: "string", description: "New title for the forum post" },
        tags: { type: "array", items: { type: "string" }, description: "Tags to apply (by name or ID). Replaces all existing tags." },
        archived: { type: "boolean", description: "Whether to archive or unarchive the post" },
        locked: { type: "boolean", description: "Whether to lock or unlock the post" },
        pinned: { type: "boolean", description: "Whether to pin or unpin the post at the top of its forum channel" }
      },
      required: ["threadId"]
    }
  },
  {
    name: "discord_edit_message",
    description: "Edits a message previously sent by the bot. Only messages authored by the bot can be edited.",
    inputSchema: {
      type: "object",
      properties: {
        channelId: { type: "string", description: "The ID of the channel containing the message" },
        messageId: { type: "string", description: "The ID of the message to edit" },
        content: { type: "string", description: "The new content for the message" }
      },
      required: ["channelId", "messageId", "content"]
    }
  },
  {
    name: "discord_forward_message",
    description: "Forwards an existing message, including its attachments (e.g. images), to another channel like Discord's Forward button. Works across servers the bot is in. The forward is a snapshot and cannot be edited afterwards.",
    inputSchema: {
      type: "object",
      properties: {
        sourceChannelId: { type: "string", description: "The ID of the channel containing the message to forward" },
        messageId: { type: "string", description: "The ID of the message to forward" },
        targetChannelId: { type: "string", description: "The ID of the channel to forward the message to" }
      },
      required: ["sourceChannelId", "messageId", "targetChannelId"]
    }
  },
  {
    name: "discord_delete_message",
    description: "Deletes a specific message from a Discord text channel",
    inputSchema: {
      type: "object",
      properties: {
        channelId: { type: "string" },
        messageId: { type: "string" },
        reason: { type: "string" }
      },
      required: ["channelId", "messageId"]
    }
  },
  {
    name: "discord_pin_message",
    description: "Pins a message to its channel. A channel can hold at most 50 pinned messages.",
    inputSchema: {
      type: "object",
      properties: {
        channelId: { type: "string", description: "The ID of the channel containing the message" },
        messageId: { type: "string", description: "The ID of the message to pin" },
        reason: { type: "string", description: "Optional reason for audit logs" }
      },
      required: ["channelId", "messageId"]
    }
  },
  {
    name: "discord_unpin_message",
    description: "Removes a message from its channel's pinned messages.",
    inputSchema: {
      type: "object",
      properties: {
        channelId: { type: "string", description: "The ID of the channel containing the message" },
        messageId: { type: "string", description: "The ID of the message to unpin" },
        reason: { type: "string", description: "Optional reason for audit logs" }
      },
      required: ["channelId", "messageId"]
    }
  },
  {
    name: "discord_list_pinned_messages",
    description: "Lists the pinned messages of a channel, newest pin first.",
    inputSchema: {
      type: "object",
      properties: {
        channelId: { type: "string", description: "The ID of the channel to list pinned messages from" },
        limit: { type: "number", description: "Maximum number of pinned messages to return (1-50, default 50)" }
      },
      required: ["channelId"]
    }
  },
  {
    name: "discord_create_webhook",
    description: "Creates a new webhook for a Discord channel",
    inputSchema: {
      type: "object",
      properties: {
        channelId: { type: "string" },
        name: { type: "string" },
        avatar: { type: "string" },
        reason: { type: "string" }
      },
      required: ["channelId", "name"]
    }
  },
  {
    name: "discord_send_webhook_message",
    description: "Sends a message to a Discord channel using a webhook",
    inputSchema: {
      type: "object",
      properties: {
        webhookId: { type: "string" },
        webhookToken: { type: "string" },
        content: { type: "string" },
        username: { type: "string" },
        avatarURL: { type: "string" },
        threadId: { type: "string" }
      },
      required: ["webhookId", "webhookToken", "content"]
    }
  },
  {
    name: "discord_edit_webhook",
    description: "Edits an existing webhook for a Discord channel",
    inputSchema: {
      type: "object",
      properties: {
        webhookId: { type: "string" },
        webhookToken: { type: "string" },
        name: { type: "string" },
        avatar: { type: "string" },
        channelId: { type: "string" },
        reason: { type: "string" }
      },
      required: ["webhookId"]
    }
  },
  {
    name: "discord_delete_webhook",
    description: "Deletes an existing webhook for a Discord channel",
    inputSchema: {
      type: "object",
      properties: {
        webhookId: { type: "string" },
        webhookToken: { type: "string" },
        reason: { type: "string" }
      },
      required: ["webhookId"]
    }
  },
  {
    name: "discord_list_servers",
    description: "Lists all Discord servers the bot is a member of",
    inputSchema: {
      type: "object",
      properties: {},
      required: []
    }
  },
  {
    name: "discord_search_messages",
    description: "Searches for messages in a Discord server",
    inputSchema: {
      type: "object",
      properties: {
        guildId: { type: "string", description: "The ID of the Discord server (guild) to search within" },
        content: { type: "string", description: "Search for messages containing specific text" },
        authorId: { type: "string", description: "Filter messages by a specific user ID" },
        mentions: { type: "string", description: "Filter messages that mention a specific user ID" },
        has: { type: "string", description: "Filter messages that contain specific content types (e.g., link, embed, file, poll, image, video, sound, sticker, snapshot)", enum: ["link", "embed", "file", "poll", "image", "video", "sound", "sticker", "snapshot"] },
        maxId: { type: "string", description: "Filter messages with IDs less than this value (messages before this ID)" },
        minId: { type: "string", description: "Filter messages with IDs greater than this value (messages after this ID)" },
        channelId: { type: "string", description: "Filter messages within a specific channel ID" },
        pinned: { type: "boolean", description: "Filter messages based on whether they are pinned" },
        authorType: { type: "string", description: "Filter messages by author type (user, bot, webhook)", enum: ["user", "bot", "webhook"] },
        sortBy: { type: "string", description: "Sort results by 'timestamp' or 'relevance'", enum: ["timestamp", "relevance"] },
        sortOrder: { type: "string", description: "Sort order: 'desc' for descending or 'asc' for ascending", enum: ["desc", "asc"] },
        limit: { type: "number", description: "Maximum number of messages to return (default 25, max 100)" },
        offset: { type: "number", description: "Number of messages to skip (for pagination)" }
      },
      required: ["guildId"]
    }
  },
  {
    name: "discord_list_roles",
    description: "Lists all roles in a Discord server with their properties",
    inputSchema: {
      type: "object",
      properties: {
        guildId: { type: "string" }
      },
      required: ["guildId"]
    }
  },
  {
    name: "discord_create_role",
    description: "Creates a new role in a Discord server",
    inputSchema: {
      type: "object",
      properties: {
        guildId: { type: "string" },
        name: { type: "string" },
        color: { type: "string", description: "Hex color string (e.g. '#FF0000') or color name" },
        hoist: { type: "boolean", description: "Whether the role should be displayed separately in the sidebar" },
        mentionable: { type: "boolean", description: "Whether the role can be mentioned by anyone" },
        permissions: { type: "array", items: { type: "string" }, description: "Array of permission flag names (e.g. ['SendMessages', 'ViewChannel'])" },
        reason: { type: "string" }
      },
      required: ["guildId", "name"]
    }
  },
  {
    name: "discord_edit_role",
    description: "Edits an existing role in a Discord server",
    inputSchema: {
      type: "object",
      properties: {
        guildId: { type: "string" },
        roleId: { type: "string" },
        name: { type: "string" },
        color: { type: "string", description: "Hex color string (e.g. '#FF0000') or color name" },
        hoist: { type: "boolean" },
        mentionable: { type: "boolean" },
        permissions: { type: "array", items: { type: "string" }, description: "Array of permission flag names" },
        position: { type: "number", description: "New position in the role hierarchy" },
        reason: { type: "string" }
      },
      required: ["guildId", "roleId"]
    }
  },
  {
    name: "discord_delete_role",
    description: "Deletes a role from a Discord server",
    inputSchema: {
      type: "object",
      properties: {
        guildId: { type: "string" },
        roleId: { type: "string" },
        reason: { type: "string" }
      },
      required: ["guildId", "roleId"]
    }
  },
  {
    name: "discord_assign_role",
    description: "Assigns a role to a member in a Discord server",
    inputSchema: {
      type: "object",
      properties: {
        guildId: { type: "string" },
        userId: { type: "string" },
        roleId: { type: "string" },
        reason: { type: "string" }
      },
      required: ["guildId", "userId", "roleId"]
    }
  },
  {
    name: "discord_remove_role",
    description: "Removes a role from a member in a Discord server",
    inputSchema: {
      type: "object",
      properties: {
        guildId: { type: "string" },
        userId: { type: "string" },
        roleId: { type: "string" },
        reason: { type: "string" }
      },
      required: ["guildId", "userId", "roleId"]
    }
  },
  {
    name: "discord_list_members",
    description: "Lists members in a Discord server with their roles",
    inputSchema: {
      type: "object",
      properties: {
        guildId: { type: "string" },
        limit: { type: "number", description: "Maximum number of members to return (default 100, max 1000)", minimum: 1, maximum: 1000, default: 100 },
        after: { type: "string", description: "User ID to paginate after" }
      },
      required: ["guildId"]
    }
  },
  {
    name: "discord_search_members",
    description: "Search server members by the start of their username or nickname (prefix match, case-insensitive). Use it to find a member's user ID.",
    inputSchema: {
      type: "object",
      properties: {
        guildId: { type: "string", description: "The ID of the server (guild) to search in." },
        query: { type: "string", description: "Start of a username or nickname." },
        limit: { type: "number", description: "Maximum number of members to return (default 10, max 1000)", minimum: 1, maximum: 1000, default: 10 }
      },
      required: ["guildId", "query"]
    }
  },
  {
    name: "discord_send_dm",
    description: "Send a direct message to a member of a server the bot is in. Refused if the user is not a member of that server or a safety limit applies; fails if the user does not accept DMs from server members.",
    inputSchema: {
      type: "object",
      properties: {
        guildId: { type: "string", description: "The server (guild) the recipient must be a member of." },
        userId: { type: "string", description: "The ID of the user to send the direct message to." },
        message: { type: "string", description: "The content of the direct message (max 2000 characters).", maxLength: 2000 }
      },
      required: ["guildId", "userId", "message"]
    }
  },
  {
    name: "discord_create_scheduled_event",
    description: "Create a scheduled event in a server. voice = in a voice channel (needs channelId); external = elsewhere (needs location and endTime).",
    inputSchema: {
      type: "object",
      properties: {
        guildId: { type: "string", description: "The ID of the server (guild) to create the event in." },
        name: { type: "string", description: "Name of the event (max 100 characters).", maxLength: 100 },
        startTime: { type: "string", description: "Start time as ISO 8601 with offset, e.g. 2026-11-20T18:00:00+01:00." },
        endTime: { type: "string", description: "End time as ISO 8601 with offset. Required for external events." },
        description: { type: "string", description: "Description of the event (max 1000 characters).", maxLength: 1000 },
        entityType: { type: "string", enum: ["voice", "external"], description: "voice = in a voice channel of the server, external = somewhere else." },
        channelId: { type: "string", description: "Voice channel ID. Required for voice events." },
        location: { type: "string", description: "Location or link (max 100 characters). Required for external events.", maxLength: 100 },
        reason: { type: "string", description: "Optional reason for audit logs." }
      },
      required: ["guildId", "name", "startTime", "entityType"]
    }
  },
  {
    name: "discord_list_scheduled_events",
    description: "List the scheduled events of a server with start, end, status, location and number of interested members.",
    inputSchema: {
      type: "object",
      properties: {
        guildId: { type: "string", description: "The ID of the server (guild) to list events for." }
      },
      required: ["guildId"]
    }
  },
  {
    name: "discord_delete_scheduled_event",
    description: "Delete a scheduled event.",
    inputSchema: {
      type: "object",
      properties: {
        guildId: { type: "string", description: "The ID of the server (guild) the event belongs to." },
        eventId: { type: "string", description: "The ID of the scheduled event to delete." }
      },
      required: ["guildId", "eventId"]
    }
  },
  {
    name: "discord_get_member",
    description: "Gets detailed information about a specific member in a Discord server",
    inputSchema: {
      type: "object",
      properties: {
        guildId: { type: "string" },
        userId: { type: "string" }
      },
      required: ["guildId", "userId"]
    }
  },
  {
    name: "discord_create_voice_channel",
    description: "Creates a new voice channel in a Discord server with an optional parent category",
    inputSchema: {
      type: "object",
      properties: {
        guildId: { type: "string" },
        channelName: { type: "string" },
        categoryId: { type: "string", description: "Parent category ID to place the channel under" },
        userLimit: { type: "number", description: "Maximum number of users allowed (0 for unlimited)", minimum: 0, maximum: 99 },
        reason: { type: "string" }
      },
      required: ["guildId", "channelName"]
    }
  },
  {
    name: "discord_set_channel_permissions",
    description: "Sets permission overrides for a role or user on a channel or category",
    inputSchema: {
      type: "object",
      properties: {
        channelId: { type: "string", description: "Channel or category ID" },
        roleId: { type: "string", description: "Role or user ID to set permissions for" },
        allow: { type: "array", items: { type: "string" }, description: "Permission flags to allow (e.g. ['ViewChannel', 'SendMessages'])" },
        deny: { type: "array", items: { type: "string" }, description: "Permission flags to deny (e.g. ['ViewChannel', 'SendMessages'])" },
        reason: { type: "string" }
      },
      required: ["channelId", "roleId"]
    }
  },
  {
    name: "discord_remove_channel_permissions",
    description: "Removes all permission overrides for a role or user on a channel or category",
    inputSchema: {
      type: "object",
      properties: {
        channelId: { type: "string", description: "Channel or category ID" },
        roleId: { type: "string", description: "Role or user ID to remove overrides for" },
        reason: { type: "string" }
      },
      required: ["channelId", "roleId"]
    }
  }
]; 