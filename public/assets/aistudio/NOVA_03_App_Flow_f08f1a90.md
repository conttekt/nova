# NOVA Chat — 03 App Flow and Screen-to-Route Map

Routes map one-to-one to the Stitch ZIP folders (folder name shown in brackets). Every user screen has Light and Dark; key screens have Desktop; 5 core screens have Urdu RTL.

## 1. Route map
### Auth and onboarding
| Route | Stitch folder |
|---|---|
| `/welcome` | welcome_to_nova, welcome_urdu_rtl |
| `/auth/phone` | phone_registration (+desktop) |
| `/auth/otp` | otp_verification (+desktop) |
| `/auth/email` | email_entry (+desktop) |
| `/auth/email/verify` | email_magic_link_verification |
| `/onboarding/profile` | profile_setup (+desktop) |
| `/onboarding/permissions` | privacy_and_permissions_onboarding |
| `/auth/new-device` | new_device_security_confirmation |

### Main app (bottom nav: Chats, Status, Calls, Settings; desktop: left rail)
| Route | Stitch folder |
|---|---|
| `/chats` | chats_inbox, chats_inbox_urdu_rtl, empty_inbox, loading_skeleton_states |
| `/` (desktop) | desktop_chat_workspace (+dark, +urdu_rtl) |
| `/chats/new` | new_chat_discover_people |
| `/chats/new/contacts` | contact_sync_privacy, contact_sync_matches |
| `/chats/:id` | conversation_view, conversation_urdu_rtl, message_actions_menu, message_info, message_delivery_states |
| `/chats/:id/search` | message_search_results |
| `/chats/:id/media` | media_links_docs |
| `/groups/:id` | group_conversation |
| `/groups/:id/info` | group_info_settings |
| `/groups/:id/invite` | group_invite_link_and_add_members |
| `/status` | status_updates |
| `/status/create` | create_status_composer |
| `/status/view/:userId` | status_story_viewer |
| `/status/privacy` | status_privacy_settings |
| `/status/muted` | muted_statuses |
| `/status/viewers/:id` | status_viewers_analytics |
| `/calls` | calls_history |
| `/calls/:id` | call_details |
| `/call/out/voice`, `/call/in/voice`, `/call/active/voice` | outgoing_voice_call, incoming_voice_call, active_voice_call |
| `/call/out/video`, `/call/in/video`, `/call/active/video` | outgoing_video_call, incoming_video_call, active_video_call |
| `/call/group/voice/:id`, `/call/group/video/:id` | active_group_voice_call, active_group_video_call |
| `/ai` | nova_ai_assistant, ai_assistant_desktop |
| `/ai/states` (component states) | ai_response_states |
| AI sheets (modal) | ai_action_confirmation, ai_summary_and_suggested_replies |
| `/settings/ai` | ai_settings_privacy |
| `/settings` | settings_home, settings_home_with_language_selector_urdu_rtl |
| `/settings/profile` | profile_and_account_settings |
| `/settings/privacy` | privacy_visibility_settings, privacy_visibility_desktop |
| `/settings/security` | security_center_safety_number |
| `/settings/devices` | linked_devices |
| `/settings/two-step` | two_step_verification_recovery |
| `/settings/notifications` | notifications_appearance |
| `/settings/help` | help_support_report_problem |
| `/settings/delete-account` | account_deletion_support, account_deletion_data_export |
| global states | network_offline_state, permission_denied_state |

### Admin (`/admin/*`, separate shell, role-guarded)
| Route | Stitch folder |
|---|---|
| `/admin/sign-in` | admin_sign_in |
| `/admin` | overview_dashboard |
| `/admin/users` | users_accounts |
| `/admin/users/:id` | user_detail_moderation |
| `/admin/reports` | moderation_reports |
| `/admin/reports/:id` | report_investigation_resolution |
| `/admin/groups` | groups_moderation |
| `/admin/fake-accounts` | fake_account_detection |
| `/admin/ai` | ai_configuration_and_usage |
| `/admin/analytics` | analytics_and_statistics |
| `/admin/audit` | audit_log |
| `/admin/settings` | admin_roles_and_system_settings |
| dialogs | admin_confirmation_dialogs |

## 2. Core journeys
1. **Onboarding:** Welcome -> phone or email -> OTP/magic link -> profile setup -> permissions (contact sync: Allow / Not now) -> Chats.
2. **New chat:** Chats -> New chat -> search username/phone (or optional contact sync) -> conversation.
3. **Send message:** Conversation -> type -> send -> Sending -> Sent -> Delivered -> Read. Failure shows "Tap to retry".
4. **Message actions:** long-press -> reaction bar + Reply/Forward/Copy/Edit/Info/Delete/Report.
5. **Status:** Status -> Create (text/photo/video) -> choose audience -> publish -> viewer (progress, reply). Expires after 24 h.
6. **Calls:** Chat header call icon -> Outgoing -> Active -> End -> Call history. Incoming -> Accept/Decline -> Active. Group: Add person -> participants grid -> Leave.
7. **Security:** Settings -> Privacy/Security -> encryption info -> Safety number (QR) -> Linked devices -> Revoke.
8. **AI:** AI assistant (or "Ask NOVA" in chat) -> ask -> response (generating/stopped/retry) -> proposed action -> **confirmation card** -> Confirm or Cancel. Smart reply: select messages -> AI suggests -> edit -> user taps Send.
9. **Admin:** Sign-in + MFA -> Overview -> Reports -> Report detail -> Resolve/Dismiss/Warn/Suspend/Escalate -> confirmation dialog (reason + MFA for sensitive) -> audit log entry.
10. **Language/theme:** Settings -> Language (English/اردو) switches `dir` and fonts instantly; Appearance (Light/Dark/System).

## 3. Guards and redirects
- Unauthenticated -> `/welcome`. Authenticated without profile -> `/onboarding/profile`.
- New browser/device -> `/auth/new-device` confirmation before showing chats.
- `/admin/*` requires admin role + MFA; non-admins get 404 (no admin nav is rendered).
- Permission denied (contacts, camera, mic, notifications) -> permission_denied_state with how-to-enable guidance.
- Offline -> offline banner; queue messages.

## 4. Responsive behavior
- Mobile (<768): single column, bottom nav, full-screen chat/status/call.
- Tablet (768–1199): two panels (list + content).
- Desktop (>=1200): rail + list + content; admin uses dark navy sidebar + tables (cards on mobile).
