# NOVA Chat — 04 UI/UX Brief (from the Stitch ZIP)

**The Stitch ZIP is the visual source of truth. If anything here differs from the ZIP screens, follow the ZIP.**

## 1. Theme
- Identity in ZIP: **Royal Blue + Yellow accent**, white/slate neutrals. (Original requirement said Green; owner must confirm. Implement tokens as CSS variables so a re-theme is a one-file change.)
- Light "Modern Messenger" and Dark "Obsidian Signal".

| Token | Light | Dark |
|---|---|---|
| brand-primary | #1E40AF | #3B82F6 |
| brand-deep | #1E3A8A | #1D4ED8 |
| brand-accent | #FACC15 | #EAB308 |
| accent-hover | #CA8A04 | #CA8A04 |
| surface-base | #FAF8FF | #0B1326 |
| surface-card | #FFFFFF | #131B2E |
| surface-muted / container | #F2F3FF / #EAEBFF | #1B243B |
| success / warning / danger / info | #10B981 / #F59E0B / #EF4444 / #06B6D4 | same |

Full token list: `nova_chat_design_system_component_spec_sheet.md` and the `DESIGN.md` files in `modern_messenger/` and `obsidian_signal/`.

## 2. Typography
- Latin: **Plus Jakarta Sans**; mono: **JetBrains Mono** (safety numbers, hashes).
- Urdu: **Noto Nastaliq Urdu** (headings), **Noto Naskh Arabic** (body, increased line-height).
- Scale: display 32/40, heading-lg 24/32, heading-md 18/26, body 15/22, label 13/18, mono 11/16.

## 3. Shape and spacing
Radii 6 / 10 / 16 / full. Spacing 4, 8, 12, 16 (screen padding), 24, 32. Sent bubble radius `18 18 4 18`; received `18 18 18 4`. Touch targets >= 48 px.

## 4. Component inventory (build as shared components)
Logo, Avatar + presence dot + group avatar, Button (primary/secondary/tertiary/destructive), TextField, PhoneInput, OtpInput, SearchField, Tabs, BottomNav, DesktopRail, ChatListItem, ConversationHeader, MessageBubble (sent/received), MessageStatus, ReactionBar, ActionSheet, Composer, AttachmentMenu, StatusRing, StatusCard, StoryViewer + ProgressBars, CallControls, CallStateBanner, ParticipantTile/Grid, EncryptionBanner, PermissionDialog, ConfirmDialog, Toast, Tooltip, Dropdown, EmptyState, Skeleton, OfflineBanner, ErrorState, AiBadge ("AI-generated"), AiConfirmCard, MetricCard, DataTable (card layout on mobile), FilterBar, ModerationBadge, RoleBadge.
States for each: default, hover, focus, pressed, disabled, loading, error, selected.

## 5. Interaction and content rules
- Message state shown by **icon + text label** (Sending, Sent, Delivered, Read, Failed). Never color alone.
- Call UI: say "NOVA voice call / NOVA video call". No E2EE claim for calls.
- AI: every AI output gets an "AI-generated" badge; suggestions are editable; Send needs explicit tap; actions use a confirmation card.
- Contact sync: always labelled **Optional**, with "Change or revoke anytime" and "Stop syncing & delete uploaded data".
- Admin: dark navy sidebar, "NOVA Admin" wordmark, role badge. For E2EE content show "Content unavailable — end-to-end encrypted. Only user-submitted reports are reviewable." Never show passwords, OTPs, keys, secrets.
- Charts always have a data-table toggle for accessibility.
- Use only fictional names/numbers (as in the ZIP).

## 6. Urdu / RTL
- Set `<html dir="rtl" lang="ur">`; use Tailwind logical utilities (`ms-`, `me-`, `ps-`, `pe-`, `text-start`).
- Mirror layouts, back arrows, swipe actions, sent/received bubble sides.
- Keep phone numbers, usernames, timestamps LTR (`dir="ltr"` / `<bdi>`).
- Persist language in profile + localStorage; switch without reload.

## 7. Motion and feedback
Subtle 150–250 ms transitions, honour `prefers-reduced-motion`. Typing dots, call ring animation, status progress bars. Toasts for success; inline errors for forms.

## 8. Known design gaps to fix during build (not blockers)
- Some mobile screens have no explicit light/dark twin in the ZIP; generate from tokens.
- Urdu RTL exists for 5 screens only; apply the same mirroring rules to all others.
- Admin screens are desktop-first; build responsive card layouts for mobile.
- Some Stitch screens use Tailwind CDN + inline config: re-implement as shared components, do not copy HTML.
