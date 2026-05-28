# Desktop Pet App Roadmap

## Product Direction

Build a local-first desktop pet app. The first production target is macOS, while the architecture should keep Windows support practical later.

Core idea:
- Users create pets from local photos and videos.
- Users name custom actions such as sitting, walking, sleeping, or acting cute.
- Pets live as transparent always-on-top desktop windows.
- Pets support drag, click, double-click, right-click menu, hover reactions, state switching, and reminder behaviors.
- All personal media is stored locally by default.

## Recommended Tech Stack

First version:
- Electron for desktop shell, transparent windows, tray, notifications, auto-start, and cross-platform future support.
- React or plain TypeScript UI for settings and pet management.
- SQLite for local metadata.
- Local filesystem for images, videos, audio, and generated animation frames.
- FFmpeg for video frame extraction and media conversion.
- hatch-pet workflow for turning pet references into consistent animated pet assets.

Optional later:
- Tauri if app size and native footprint become a priority.
- OpenAI API for AI chat and personality-driven dialogue.
- Calendar integrations after the local MVP is stable.

## MVP Scope

Version 0.1 should include:
- Create one pet profile with name, species/breed, personality, photos, and videos.
- Add custom actions with user-defined names.
- Import a video for each action and extract representative frames.
- Play actions in a transparent always-on-top pet window.
- Drag pet around the desktop.
- Right-click menu for selecting actions and opening settings.
- Basic reminders:
  - work timer
  - break timer
  - water reminder
  - standing reminder
- Reminder output:
  - pet action
  - speech bubble
  - optional sound
- Settings:
  - pet size
  - transparency
  - animation speed
  - reminder intervals
  - speech style: cute, sarcastic, quiet, encouraging

Defer from MVP:
- Multi-pet support.
- Calendar and todo integrations.
- AI chat.
- Growth system, intimacy, achievements.
- Cloud sync and backup.
- Windows packaging.

## Data Model Draft

Pet:
- id
- name
- species
- breed
- personality
- voice_style
- created_at

Action:
- id
- pet_id
- name
- type: custom, idle, work, rest, sleep, reminder, waiting
- source_video_path
- frames_dir
- thumbnail_path
- frame_rate
- loop_mode

Reminder:
- id
- type: work, break, water, stand
- interval_minutes
- enabled
- action_id
- speech_text
- sound_path

AppSettings:
- launch_at_login
- always_on_top
- click_through_mode
- pet_scale
- pet_opacity
- animation_speed
- last_pet_position

## First Implementation Milestones

1. Scaffold Electron app.
2. Create transparent always-on-top pet window.
3. Add draggable pet sprite playback.
4. Add tray menu and right-click pet menu.
5. Build settings window for pet profile and action upload.
6. Add FFmpeg frame extraction from uploaded videos.
7. Store pet/action metadata locally.
8. Add work timer and reminder behavior.
9. Add speech bubble and custom reminder text.
10. Package a macOS development build.

## Key Product Decisions To Make Soon

Before coding too far, decide:
- Should the first pet renderer play raw video frames, spritesheets, or both?
- Should the pet window allow click-through mode when idle?
- Should extracted frames keep the original background, or should the app require transparent/processed assets?
- Should users manually pick the best loop frames after extraction?
- Should reminders be global app-level settings or per-pet settings?

## Suggested Next Step

Start with a tiny working prototype:

Create an Electron app with:
- one transparent pet window
- one settings window
- one sample pet animation
- drag-to-move
- tray menu
- a 25-minute test reminder that triggers an action and speech bubble

Once that loop works, add uploads, frame extraction, and custom actions.
