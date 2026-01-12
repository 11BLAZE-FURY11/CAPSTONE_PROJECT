# Study Assistant - Feature Specification Document

> **Version:** 1.0  
> **Last Updated:** January 11, 2026  
> **Status:** Planning Phase

---

## Table of Contents

1. [Overview](#overview)
2. [Feature 1: Dark Mode Toggle](#feature-1-dark-mode-toggle)
3. [Feature 2: Chat History & Sessions](#feature-2-chat-history--sessions)
4. [Feature 3: Flashcard Generator](#feature-3-flashcard-generator)
5. [Feature 4: Quiz Mode](#feature-4-quiz-mode)
6. [Feature 5: Study Progress Dashboard](#feature-5-study-progress-dashboard)
7. [Feature 6: Semantic Search UI](#feature-6-semantic-search-ui)
8. [Navigation & Information Architecture](#navigation--information-architecture)
9. [Design System Considerations](#design-system-considerations)

---

## Overview

### Purpose
Transform the Study Assistant from a simple RAG chat interface into a comprehensive study companion that helps users learn, retain, and track their progress with uploaded study materials.

### Target Users
- Students preparing for exams
- Professionals learning new topics
- Anyone wanting to study documents effectively

### Core User Journey
```
Upload Documents → Study (Chat/Search) → Generate Flashcards/Quizzes → Track Progress → Master Material
```

---

## Feature 1: Dark Mode Toggle

### User Story
> "As a user, I want to switch between light and dark themes so that I can study comfortably in different lighting conditions."

### UX Flow

```
┌─────────────────────────────────────────────────────────┐
│  Header                                                 │
│  ┌──────┐                              ┌─────────────┐  │
│  │ Logo │                              │ 🌙/☀️ Toggle │  │
│  └──────┘                              └─────────────┘  │
└─────────────────────────────────────────────────────────┘
```

### Interaction Design

1. **Location**: Top-right corner of the header, before the Documents button
2. **Toggle Type**: Icon button with smooth transition
3. **States**:
   - ☀️ Sun icon → Currently in Light Mode (click to switch to Dark)
   - 🌙 Moon icon → Currently in Dark Mode (click to switch to Light)

### Behavior

| Action | Result |
|--------|--------|
| Click toggle | Instant theme switch with 200ms transition |
| First visit | Detect system preference (prefers-color-scheme) |
| Subsequent visits | Remember user's last choice (localStorage) |

### Visual Feedback
- Smooth color transition across all elements (200ms ease)
- Icon rotates/morphs during transition
- No flash of unstyled content on page load

### Persistence
- Store preference in `localStorage` as `theme: 'light' | 'dark' | 'system'`
- Apply theme before React hydration to prevent flicker

---

## Feature 2: Chat History & Sessions

### User Story
> "As a user, I want my conversations to be saved so I can continue studying where I left off."

### UX Flow

```
┌─────────────────────────────────────────────────────────────────┐
│  HEADER                                                         │
│  ┌──────┐  Study Assistant    [History 📜] [Docs 📁] [🌙]      │
└─────────────────────────────────────────────────────────────────┘
                                      │
                                      ▼
┌─────────────────────────────────────────────────────────────────┐
│  HISTORY SIDEBAR (slides from left)                             │
│  ┌───────────────────────────────────────────────────────────┐  │
│  │  📜 Chat History                              [+ New] [X] │  │
│  ├───────────────────────────────────────────────────────────┤  │
│  │  🔵 Current Session                                       │  │
│  │      "What are the main topics..."                        │  │
│  │      Today, 2:30 PM • 5 messages                          │  │
│  ├───────────────────────────────────────────────────────────┤  │
│  │  ⚪ Physics Chapter 3 Study                               │  │
│  │      "Explain Newton's laws..."                           │  │
│  │      Yesterday • 12 messages                              │  │
│  ├───────────────────────────────────────────────────────────┤  │
│  │  ⚪ Biology Exam Prep                                     │  │
│  │      "What is photosynthesis..."                          │  │
│  │      Jan 8 • 24 messages                                  │  │
│  ├───────────────────────────────────────────────────────────┤  │
│  │                    Load More...                           │  │
│  └───────────────────────────────────────────────────────────┘  │
└─────────────────────────────────────────────────────────────────┘
```

### Session Card Design

```
┌─────────────────────────────────────────────────────────┐
│  📝 Session Title (editable)                    [⋮]    │
│  ─────────────────────────────────────────────────────  │
│  "First message preview truncated to 50 chars..."       │
│  ─────────────────────────────────────────────────────  │
│  📅 Jan 10, 2026  •  💬 15 messages  •  📄 3 sources   │
└─────────────────────────────────────────────────────────┘
         │
         └─► [⋮] Menu Options:
               • ✏️ Rename
               • 🗑️ Delete
```

### Interaction Design

| Action | Result |
|--------|--------|
| Click "History" button | Slide-in sidebar from left (300ms ease) |
| Click session card | Load that conversation, close sidebar |
| Click "+ New" | Clear current chat, start fresh session |
| Click outside sidebar | Close sidebar |
| Hover session card | Show subtle highlight, reveal delete option |
| Click delete | Show confirmation dialog |

### Session Data Structure

Each session stores:
- **ID**: Unique identifier
- **Title**: Auto-generated from first message (editable)
- **Messages**: Array of all messages with timestamps
- **Created At**: When session started
- **Updated At**: Last activity timestamp
- **Document Sources**: Which documents were referenced
- **Message Count**: Quick stat display

### Auto-Save Behavior

- Save to localStorage after each message exchange
- Debounce saves (500ms) to prevent excessive writes
- Maximum 50 sessions stored (oldest auto-deleted)
- Each session capped at ~100KB (warn user if exceeded)

### Empty State

```
┌─────────────────────────────────────────────────────────┐
│                                                         │
│                   📜                                    │
│                                                         │
│            No chat history yet                          │
│                                                         │
│     Start a conversation to see it appear here          │
│                                                         │
│              [ Start Chatting → ]                       │
│                                                         │
└─────────────────────────────────────────────────────────┘
```

---

## Feature 3: Flashcard Generator

### User Story
> "As a user, I want to generate flashcards from my documents so I can memorize key concepts effectively."

### UX Flow Overview

```
┌──────────────────────────────────────────────────────────────────┐
│  Main Navigation                                                 │
│  ┌────────┐  ┌────────────┐  ┌────────────┐  ┌─────────────────┐ │
│  │  Chat  │  │ Flashcards │  │   Quiz     │  │    Dashboard    │ │
│  │   💬   │  │     📇     │  │    📝      │  │       📊        │ │
│  └────────┘  └────────────┘  └────────────┘  └─────────────────┘ │
└──────────────────────────────────────────────────────────────────┘
```

### Flashcard Tab Layout

```
┌─────────────────────────────────────────────────────────────────┐
│  📇 Flashcards                                                  │
│  ───────────────────────────────────────────────────────────────│
│  ┌─────────────────────────────────────────────────────────────┐│
│  │  Generate New Flashcards                                    ││
│  │  ─────────────────────────────────────────────────────────  ││
│  │  📄 Source:  [ All Documents        ▼ ]                     ││
│  │  🔢 Count:   [ 10 cards             ▼ ]                     ││
│  │  📊 Difficulty: [Easy] [Medium] [Hard]                      ││
│  │                                                              ││
│  │  [ ✨ Generate Flashcards ]                                  ││
│  └─────────────────────────────────────────────────────────────┘│
│                                                                  │
│  ─────────────────────────────────────────────────────────────  │
│  My Flashcard Decks                                              │
│  ─────────────────────────────────────────────────────────────  │
│  ┌───────────────┐ ┌───────────────┐ ┌───────────────┐          │
│  │ Physics Ch.3  │ │ Biology Exam  │ │   + New Deck  │          │
│  │ ───────────── │ │ ───────────── │ │               │          │
│  │ 15 cards      │ │ 24 cards      │ │      ➕       │          │
│  │ 60% mastered  │ │ 35% mastered  │ │               │          │
│  │               │ │               │ │               │          │
│  │ [Study Now]   │ │ [Study Now]   │ │               │          │
│  └───────────────┘ └───────────────┘ └───────────────┘          │
└─────────────────────────────────────────────────────────────────┘
```

### Flashcard Study Mode

```
┌─────────────────────────────────────────────────────────────────┐
│  Studying: Physics Chapter 3           [X Close]                │
│  Card 5 of 15                          ████████░░░░░ 33%        │
│  ───────────────────────────────────────────────────────────────│
│                                                                  │
│  ┌─────────────────────────────────────────────────────────────┐│
│  │                                                             ││
│  │                                                             ││
│  │                    FRONT OF CARD                            ││
│  │                                                             ││
│  │         What is Newton's First Law of Motion?               ││
│  │                                                             ││
│  │                                                             ││
│  │                                                             ││
│  │                   [ 👆 Tap to flip ]                        ││
│  │                                                             ││
│  └─────────────────────────────────────────────────────────────┘│
│                                                                  │
│  ───────────────────────────────────────────────────────────────│
│  After revealing answer:                                         │
│                                                                  │
│  How well did you know this?                                     │
│  ┌──────────┐  ┌──────────┐  ┌──────────┐  ┌──────────┐         │
│  │   😫     │  │   🤔     │  │   😊     │  │   🎯     │         │
│  │  Again   │  │   Hard   │  │   Good   │  │   Easy   │         │
│  │  <1 min  │  │  <10 min │  │   1 day  │  │  4 days  │         │
│  └──────────┘  └──────────┘  └──────────┘  └──────────┘         │
└─────────────────────────────────────────────────────────────────┘
```

### Card Flip Animation
- 3D flip effect (transform: rotateY)
- Duration: 400ms ease-in-out
- Tap anywhere on card to flip
- Keyboard: Space or Enter to flip

### Spaced Repetition Logic

| Rating | Next Review |
|--------|-------------|
| Again  | 1 minute    |
| Hard   | 10 minutes  |
| Good   | 1 day       |
| Easy   | 4 days      |

Cards are sorted by "due for review" when starting a study session.

### Generation Flow

1. User selects source document(s)
2. User selects number of cards (5, 10, 15, 20)
3. User selects difficulty level
4. Click "Generate" → Loading state with progress
5. AI generates Q&A pairs from document content
6. User can edit/delete individual cards before saving
7. Save creates a new deck

### Edit Card Modal

```
┌─────────────────────────────────────────────────────────┐
│  Edit Flashcard                                  [X]    │
│  ─────────────────────────────────────────────────────  │
│  Question (Front):                                      │
│  ┌─────────────────────────────────────────────────────┐│
│  │ What is Newton's First Law of Motion?              ││
│  └─────────────────────────────────────────────────────┘│
│                                                         │
│  Answer (Back):                                         │
│  ┌─────────────────────────────────────────────────────┐│
│  │ An object at rest stays at rest, and an object     ││
│  │ in motion stays in motion, unless acted upon by    ││
│  │ an external force.                                 ││
│  └─────────────────────────────────────────────────────┘│
│                                                         │
│  Source: physics_chapter3.pdf (page 42)                 │
│                                                         │
│           [ Cancel ]        [ Save Changes ]            │
└─────────────────────────────────────────────────────────┘
```

---

## Feature 4: Quiz Mode

### User Story
> "As a user, I want to take quizzes generated from my documents so I can test my knowledge and track my learning progress."

### Quiz Tab Layout

```
┌─────────────────────────────────────────────────────────────────┐
│  📝 Quiz Mode                                                   │
│  ───────────────────────────────────────────────────────────────│
│  ┌─────────────────────────────────────────────────────────────┐│
│  │  Generate New Quiz                                          ││
│  │  ─────────────────────────────────────────────────────────  ││
│  │  📄 Source:  [ All Documents        ▼ ]                     ││
│  │                                                              ││
│  │  Question Types:                                             ││
│  │  ☑️ Multiple Choice    ☑️ True/False    ☑️ Fill in Blank    ││
│  │                                                              ││
│  │  🔢 Questions: [ 10               ▼ ]                        ││
│  │  ⏱️ Time Limit: [ No Limit        ▼ ]                        ││
│  │                                                              ││
│  │  [ ✨ Generate Quiz ]                                        ││
│  └─────────────────────────────────────────────────────────────┘│
│                                                                  │
│  ─────────────────────────────────────────────────────────────  │
│  Recent Quizzes                                                  │
│  ─────────────────────────────────────────────────────────────  │
│  ┌─────────────────────────────────────────────────────────────┐│
│  │  Physics Chapter 3 Quiz                    Score: 8/10 ✨   ││
│  │  Jan 10, 2026 • 10 questions • 5 min                        ││
│  │  [Review Answers]  [Retake Quiz]                             ││
│  └─────────────────────────────────────────────────────────────┘│
│  ┌─────────────────────────────────────────────────────────────┐│
│  │  Biology Fundamentals                      Score: 6/15 📚   ││
│  │  Jan 8, 2026 • 15 questions • 12 min                        ││
│  │  [Review Answers]  [Retake Quiz]                             ││
│  └─────────────────────────────────────────────────────────────┘│
└─────────────────────────────────────────────────────────────────┘
```

### Quiz Taking Interface

#### Multiple Choice Question

```
┌─────────────────────────────────────────────────────────────────┐
│  Quiz: Physics Chapter 3                                        │
│  Question 3 of 10                    ⏱️ 4:32 remaining          │
│  ███████░░░░░░░░░░░░░ 30%                                       │
│  ───────────────────────────────────────────────────────────────│
│                                                                  │
│  What is the SI unit of force?                                   │
│                                                                  │
│  ┌─────────────────────────────────────────────────────────────┐│
│  │  ○  A) Joule                                                ││
│  └─────────────────────────────────────────────────────────────┘│
│  ┌─────────────────────────────────────────────────────────────┐│
│  │  ○  B) Newton                                               ││
│  └─────────────────────────────────────────────────────────────┘│
│  ┌─────────────────────────────────────────────────────────────┐│
│  │  ○  C) Watt                                                 ││
│  └─────────────────────────────────────────────────────────────┘│
│  ┌─────────────────────────────────────────────────────────────┐│
│  │  ○  D) Pascal                                               ││
│  └─────────────────────────────────────────────────────────────┘│
│                                                                  │
│  ───────────────────────────────────────────────────────────────│
│  [ ← Previous ]                              [ Next → ]          │
└─────────────────────────────────────────────────────────────────┘
```

#### True/False Question

```
┌─────────────────────────────────────────────────────────────────┐
│  Question 5 of 10                                               │
│  ───────────────────────────────────────────────────────────────│
│                                                                  │
│  True or False:                                                  │
│                                                                  │
│  "Photosynthesis occurs only in the presence of sunlight."      │
│                                                                  │
│     ┌─────────────────┐       ┌─────────────────┐               │
│     │                 │       │                 │               │
│     │      TRUE       │       │      FALSE      │               │
│     │       ✓         │       │        ✗        │               │
│     │                 │       │                 │               │
│     └─────────────────┘       └─────────────────┘               │
│                                                                  │
└─────────────────────────────────────────────────────────────────┘
```

#### Fill in the Blank Question

```
┌─────────────────────────────────────────────────────────────────┐
│  Question 7 of 10                                               │
│  ───────────────────────────────────────────────────────────────│
│                                                                  │
│  Fill in the blank:                                              │
│                                                                  │
│  "The process by which plants convert carbon dioxide and        │
│   water into glucose is called _____________."                   │
│                                                                  │
│  ┌─────────────────────────────────────────────────────────────┐│
│  │                                                             ││
│  │  Type your answer...                                        ││
│  │                                                             ││
│  └─────────────────────────────────────────────────────────────┘│
│                                                                  │
│  💡 Hint: It's a 14-letter word starting with 'P'               │
│                                                                  │
└─────────────────────────────────────────────────────────────────┘
```

### Answer Feedback (Immediate Mode)

```
┌─────────────────────────────────────────────────────────────────┐
│  ✅ Correct!                                                    │
│  ───────────────────────────────────────────────────────────────│
│                                                                  │
│  What is the SI unit of force?                                   │
│                                                                  │
│  ┌─────────────────────────────────────────────────────────────┐│
│  │  ○  A) Joule                                                ││
│  └─────────────────────────────────────────────────────────────┘│
│  ┌─────────────────────────────────────────────────────────────┐│
│  │  ●  B) Newton  ✅                                           ││ ← Green border
│  └─────────────────────────────────────────────────────────────┘│
│  ┌─────────────────────────────────────────────────────────────┐│
│  │  ○  C) Watt                                                 ││
│  └─────────────────────────────────────────────────────────────┘│
│                                                                  │
│  📖 Explanation:                                                 │
│  The Newton (N) is the SI unit of force, named after Isaac      │
│  Newton. 1 N = 1 kg⋅m/s²                                        │
│                                                                  │
│  📄 Source: physics_chapter3.pdf, page 28                       │
│                                                                  │
│                                   [ Continue → ]                 │
└─────────────────────────────────────────────────────────────────┘
```

### Wrong Answer Feedback

```
┌─────────────────────────────────────────────────────────────────┐
│  ❌ Incorrect                                                   │
│  ───────────────────────────────────────────────────────────────│
│                                                                  │
│  ┌─────────────────────────────────────────────────────────────┐│
│  │  ●  A) Joule  ❌  (Your answer)                             ││ ← Red border
│  └─────────────────────────────────────────────────────────────┘│
│  ┌─────────────────────────────────────────────────────────────┐│
│  │  ○  B) Newton  ✅  (Correct answer)                         ││ ← Green border
│  └─────────────────────────────────────────────────────────────┘│
│                                                                  │
│  📖 Explanation:                                                 │
│  Joule is the unit of energy, not force. The Newton is the     │
│  correct SI unit of force.                                       │
│                                                                  │
│  💡 Tip: Add this to your flashcards for review                 │
│     [ Add to Flashcards ]                                        │
│                                                                  │
└─────────────────────────────────────────────────────────────────┘
```

### Quiz Results Screen

```
┌─────────────────────────────────────────────────────────────────┐
│                         🎉                                       │
│                   Quiz Complete!                                 │
│  ───────────────────────────────────────────────────────────────│
│                                                                  │
│                    ┌───────────────┐                             │
│                    │               │                             │
│                    │    8 / 10     │                             │
│                    │     80%       │                             │
│                    │      ⭐⭐⭐⭐     │                             │
│                    │               │                             │
│                    └───────────────┘                             │
│                                                                  │
│  ───────────────────────────────────────────────────────────────│
│  Performance Breakdown:                                          │
│                                                                  │
│  ✅ Multiple Choice:    5/6  (83%)                              │
│  ✅ True/False:         2/2  (100%)                             │
│  ⚠️ Fill in Blank:      1/2  (50%)                              │
│                                                                  │
│  ⏱️ Time Taken: 6 min 32 sec                                    │
│  📈 Improvement: +15% from last attempt                          │
│                                                                  │
│  ───────────────────────────────────────────────────────────────│
│                                                                  │
│  [ Review All Answers ]    [ Retake Quiz ]    [ Back to Home ]  │
│                                                                  │
└─────────────────────────────────────────────────────────────────┘
```

### Quiz Review Mode

Allows scrolling through all questions with:
- Your answer highlighted
- Correct answer shown
- Explanation for each
- Filter: "Show only incorrect" toggle

---

## Feature 5: Study Progress Dashboard

### User Story
> "As a user, I want to see my study progress over time so I can understand my learning patterns and stay motivated."

### Dashboard Layout

```
┌─────────────────────────────────────────────────────────────────┐
│  📊 Study Dashboard                                              │
│  ───────────────────────────────────────────────────────────────│
│                                                                  │
│  ┌─────────────────────────────────────────────────────────────┐│
│  │  Welcome back, Student! 👋                                   ││
│  │  You've studied for 2h 45m this week                         ││
│  └─────────────────────────────────────────────────────────────┘│
│                                                                  │
│  ─────────────────────────────────────────────────────────────  │
│  Quick Stats                                                     │
│  ─────────────────────────────────────────────────────────────  │
│  ┌───────────────┐ ┌───────────────┐ ┌───────────────┐ ┌───────┐│
│  │  📚           │ │  🎯           │ │  📇           │ │  🔥   ││
│  │  12           │ │  85%          │ │  156          │ │  7    ││
│  │  Documents    │ │  Avg Quiz     │ │  Cards        │ │  Day  ││
│  │  Uploaded     │ │  Score        │ │  Mastered     │ │ Streak││
│  └───────────────┘ └───────────────┘ └───────────────┘ └───────┘│
│                                                                  │
│  ─────────────────────────────────────────────────────────────  │
│  Study Time This Week                                            │
│  ─────────────────────────────────────────────────────────────  │
│  ┌─────────────────────────────────────────────────────────────┐│
│  │                                                             ││
│  │  60m │        ██                                            ││
│  │      │        ██  ██                                        ││
│  │  40m │    ██  ██  ██      ██                                ││
│  │      │    ██  ██  ██  ██  ██                                ││
│  │  20m │ ██ ██  ██  ██  ██  ██  ░░                            ││
│  │      └─────────────────────────────                         ││
│  │        Mon Tue Wed Thu Fri Sat Sun                          ││
│  │                                                             ││
│  └─────────────────────────────────────────────────────────────┘│
│                                                                  │
│  ─────────────────────────────────────────────────────────────  │
│  Document Coverage                                               │
│  ─────────────────────────────────────────────────────────────  │
│  ┌─────────────────────────────────────────────────────────────┐│
│  │  physics_chapter3.pdf                                       ││
│  │  ████████████████████████████░░░░░░░░░░  75% covered        ││
│  │                                                             ││
│  │  biology_notes.pdf                                          ││
│  │  ████████████████░░░░░░░░░░░░░░░░░░░░░░  40% covered        ││
│  │                                                             ││
│  │  chemistry_formulas.docx                                    ││
│  │  ████████████████████████████████████░░  90% covered        ││
│  └─────────────────────────────────────────────────────────────┘│
│                                                                  │
│  ─────────────────────────────────────────────────────────────  │
│  Topic Mastery                                                   │
│  ─────────────────────────────────────────────────────────────  │
│  ┌─────────────────────────────────────────────────────────────┐│
│  │        ╭─────────────────────────────────────╮              ││
│  │       ╱           Physics                     ╲             ││
│  │      │              75%                        │            ││
│  │      │   ┌────────────────────────┐           │            ││
│  │      │   │      Chemistry         │           │            ││
│  │      │   │         85%            │           │            ││
│  │       ╲  └────────────────────────┘          ╱             ││
│  │        ╰─────────────────────────────────────╯              ││
│  │                   Biology 60%                               ││
│  │                                                             ││
│  └─────────────────────────────────────────────────────────────┘│
│                                                                  │
│  ─────────────────────────────────────────────────────────────  │
│  Recent Activity                                                 │
│  ─────────────────────────────────────────────────────────────  │
│  │ 🎯 Completed Physics Quiz • Score: 8/10 • 2 hours ago       │
│  │ 📇 Reviewed 24 flashcards • 18 correct • 4 hours ago        │
│  │ 💬 Chat session: 15 messages • Yesterday                    │
│  │ 📄 Uploaded chemistry_formulas.docx • 2 days ago            │
│                                                                  │
└─────────────────────────────────────────────────────────────────┘
```

### Stat Card Interactions

| Card | Click Action |
|------|--------------|
| Documents | Navigate to Documents panel |
| Avg Quiz Score | Navigate to Quiz history |
| Cards Mastered | Navigate to Flashcards |
| Day Streak | Show streak calendar modal |

### Study Streak Modal

```
┌─────────────────────────────────────────────────────────────────┐
│  🔥 Study Streak                                          [X]   │
│  ───────────────────────────────────────────────────────────────│
│                                                                  │
│     7 Day Streak! Keep it up! 🎉                                │
│                                                                  │
│         January 2026                                             │
│     Su  Mo  Tu  We  Th  Fr  Sa                                  │
│          1   2   3   4 🔥 5 🔥 6 🔥                              │
│      7 🔥 8 🔥 9 🔥10 🔥11   12  13                              │
│     14  15  16  17  18  19  20                                  │
│     21  22  23  24  25  26  27                                  │
│     28  29  30  31                                              │
│                                                                  │
│  Longest Streak: 14 days (December 2025)                        │
│                                                                  │
└─────────────────────────────────────────────────────────────────┘
```

### Chart Library Considerations
- Lightweight library: recharts or Chart.js
- Responsive charts that work on mobile
- Theme-aware (light/dark mode colors)
- Accessible with proper ARIA labels

### Data Tracking

Track in localStorage:
- **Daily study time**: Minutes per day
- **Quiz attempts**: Scores, dates, topics
- **Flashcard reviews**: Cards reviewed, success rate
- **Chat sessions**: Message count, topics discussed
- **Documents**: Upload dates, access frequency

---

## Feature 6: Semantic Search UI

### User Story
> "As a user, I want to search within my documents before asking questions so I can find relevant information quickly."

### Search Tab Layout

```
┌─────────────────────────────────────────────────────────────────┐
│  🔍 Search Documents                                             │
│  ───────────────────────────────────────────────────────────────│
│  ┌─────────────────────────────────────────────────────────────┐│
│  │ 🔍 Search your documents...                                 ││
│  │                                                             ││
│  └─────────────────────────────────────────────────────────────┘│
│                                                                  │
│  Quick Filters:                                                  │
│  [ All Documents ▼ ]  [ Relevance ▼ ]  [ 10 results ▼ ]         │
│                                                                  │
│  ─────────────────────────────────────────────────────────────  │
│                                                                  │
│               🔍                                                 │
│                                                                  │
│         Search your documents                                    │
│                                                                  │
│    Type a query to find relevant passages                       │
│    from your uploaded study materials                           │
│                                                                  │
│  ─────────────────────────────────────────────────────────────  │
│  Recent Searches:                                                │
│  • Newton's laws of motion                                       │
│  • photosynthesis process                                        │
│  • chemical bonding                                              │
└─────────────────────────────────────────────────────────────────┘
```

### Search Results View

```
┌─────────────────────────────────────────────────────────────────┐
│  🔍 Search Documents                                             │
│  ───────────────────────────────────────────────────────────────│
│  ┌─────────────────────────────────────────────────────────────┐│
│  │ 🔍 Newton's laws of motion                              [X] ││
│  └─────────────────────────────────────────────────────────────┘│
│                                                                  │
│  Found 8 relevant passages                     ⏱️ 0.3 seconds    │
│  ─────────────────────────────────────────────────────────────  │
│                                                                  │
│  ┌─────────────────────────────────────────────────────────────┐│
│  │  📄 physics_chapter3.pdf                     Relevance: 95% ││
│  │  ─────────────────────────────────────────────────────────  ││
│  │  "**Newton's First Law** states that an object at rest     ││
│  │  stays at rest and an object in **motion** stays in motion ││
│  │  with the same speed and direction unless acted upon by an ││
│  │  unbalanced force. This is also known as the **law** of    ││
│  │  inertia..."                                                ││
│  │  ─────────────────────────────────────────────────────────  ││
│  │  [ Ask about this ]  [ View in context ]  [ Copy ]          ││
│  └─────────────────────────────────────────────────────────────┘│
│                                                                  │
│  ┌─────────────────────────────────────────────────────────────┐│
│  │  📄 physics_chapter3.pdf                     Relevance: 88% ││
│  │  ─────────────────────────────────────────────────────────  ││
│  │  "**Newton's Second Law** defines the relationship between ││
│  │  force, mass, and acceleration. F = ma states that the     ││
│  │  force applied to an object equals its mass times its      ││
│  │  acceleration..."                                           ││
│  │  ─────────────────────────────────────────────────────────  ││
│  │  [ Ask about this ]  [ View in context ]  [ Copy ]          ││
│  └─────────────────────────────────────────────────────────────┘│
│                                                                  │
│  ┌─────────────────────────────────────────────────────────────┐│
│  │  📄 physics_exam_notes.pdf                   Relevance: 72% ││
│  │  ─────────────────────────────────────────────────────────  ││
│  │  "Remember: **Newton's laws** are fundamental to classical ││
│  │  mechanics. The third **law** (action-reaction) explains   ││
│  │  why rockets work in space..."                              ││
│  │  ─────────────────────────────────────────────────────────  ││
│  │  [ Ask about this ]  [ View in context ]  [ Copy ]          ││
│  └─────────────────────────────────────────────────────────────┘│
│                                                                  │
│  [ Load More Results ]                                           │
└─────────────────────────────────────────────────────────────────┘
```

### "Ask About This" Flow

When user clicks "Ask about this" on a search result:
1. Navigate to Chat tab
2. Pre-populate input with: "Explain this passage: [highlighted text]"
3. Include the source context automatically

### View in Context Modal

```
┌─────────────────────────────────────────────────────────────────┐
│  📄 physics_chapter3.pdf                                 [X]    │
│  Page 42 of 156                                                 │
│  ───────────────────────────────────────────────────────────────│
│                                                                  │
│  ... forces in nature. Understanding these fundamental          │
│  principles is essential.                                        │
│                                                                  │
│  ┌─────────────────────────────────────────────────────────────┐│
│  │ ▶ Newton's First Law states that an object at rest stays   ││
│  │   at rest and an object in motion stays in motion with     ││ ← Highlighted
│  │   the same speed and direction unless acted upon by an     ││
│  │   unbalanced force. This is also known as the law of       ││
│  │   inertia.                                                  ││
│  └─────────────────────────────────────────────────────────────┘│
│                                                                  │
│  This concept was revolutionary in the 17th century when        │
│  the prevailing belief was that objects naturally came to       │
│  rest. Newton showed that...                                    │
│                                                                  │
│  ───────────────────────────────────────────────────────────────│
│  [ ← Previous Match ]        [ Next Match → ]                    │
└─────────────────────────────────────────────────────────────────┘
```

### Search Behavior

| Feature | Behavior |
|---------|----------|
| Debounce | 300ms after typing stops |
| Min query length | 3 characters |
| Highlight matches | Bold matching terms in results |
| Recent searches | Store last 10 searches |
| Clear search | X button clears and shows empty state |

### Relevance Score Display

- **90-100%**: 🟢 Green - Highly relevant
- **70-89%**: 🟡 Yellow - Relevant  
- **50-69%**: 🟠 Orange - Somewhat relevant
- **Below 50%**: Don't show (threshold)

---

## Navigation & Information Architecture

### Primary Navigation

The app will have a tab-based navigation system:

```
┌─────────────────────────────────────────────────────────────────┐
│  HEADER (always visible)                                        │
│  ┌──────────────────────────────────────────────────────────┐   │
│  │ [Logo] Study Assistant    [History] [Docs] [Theme] [User]│   │
│  └──────────────────────────────────────────────────────────┘   │
├─────────────────────────────────────────────────────────────────┤
│  MAIN NAVIGATION TABS                                           │
│  ┌────────┬────────────┬──────────┬────────────┬────────────┐   │
│  │  💬    │    🔍      │    📇    │     📝     │     📊     │   │
│  │ Chat   │  Search    │ Cards    │   Quiz     │ Dashboard  │   │
│  └────────┴────────────┴──────────┴────────────┴────────────┘   │
├─────────────────────────────────────────────────────────────────┤
│                                                                  │
│  CONTENT AREA (changes based on selected tab)                   │
│                                                                  │
│                                                                  │
│                                                                  │
└─────────────────────────────────────────────────────────────────┘
```

### Tab Descriptions

| Tab | Icon | Purpose |
|-----|------|---------|
| Chat | 💬 | AI-powered Q&A with documents |
| Search | 🔍 | Semantic search within documents |
| Cards | 📇 | Flashcard creation and study |
| Quiz | 📝 | Quiz generation and taking |
| Dashboard | 📊 | Progress tracking and stats |

### Mobile Navigation

On mobile (< 768px), tabs become a bottom navigation bar:

```
┌─────────────────────────────────────────────────────────────────┐
│                                                                  │
│                     CONTENT AREA                                │
│                                                                  │
├─────────────────────────────────────────────────────────────────┤
│  ┌────────┬──────────┬──────────┬──────────┬──────────┐         │
│  │   💬   │    🔍    │    📇    │    📝    │    📊    │         │
│  │  Chat  │  Search  │  Cards   │   Quiz   │  Stats   │         │
│  └────────┴──────────┴──────────┴──────────┴──────────┘         │
└─────────────────────────────────────────────────────────────────┘
```

---

## Design System Considerations

### Color Palette

Use existing theme variables with semantic additions:

| Purpose | Light Mode | Dark Mode |
|---------|------------|-----------|
| Success | Green 500 | Green 400 |
| Warning | Yellow 500 | Yellow 400 |
| Error | Red 500 | Red 400 |
| Info | Blue 500 | Blue 400 |

### Typography Scale

- **Headings**: Geist Sans (existing)
- **Body**: Geist Sans (existing)
- **Code/Stats**: Geist Mono (existing)

### Spacing System

Use existing Tailwind spacing with consistent patterns:
- Card padding: `p-4` (16px)
- Section gaps: `gap-6` (24px)
- Modal padding: `p-6` (24px)

### Animation Guidelines

| Type | Duration | Easing |
|------|----------|--------|
| Micro-interactions | 150ms | ease-out |
| Transitions | 200ms | ease-in-out |
| Page transitions | 300ms | ease-in-out |
| Complex animations | 400ms | custom bezier |

### Loading States

1. **Skeleton loaders** for content
2. **Spinner** for quick operations
3. **Progress bar** for known-duration tasks
4. **Shimmer text** for AI streaming (existing)

### Empty States

Every section should have a meaningful empty state with:
- Relevant icon
- Descriptive heading
- Helpful description
- Call-to-action button

### Error States

- Inline validation messages
- Toast notifications for async errors
- Full-page error boundaries for critical failures

---

## Implementation Priority

### Phase 1 (MVP)
1. ✅ Dark Mode Toggle
2. ✅ Chat History & Sessions
3. ✅ Navigation Tabs Structure

### Phase 2 (Core Study Features)
4. Semantic Search UI
5. Flashcard Generator (basic)
6. Quiz Mode (basic)

### Phase 3 (Enhanced Experience)
7. Study Progress Dashboard
8. Spaced Repetition for Flashcards
9. Detailed Quiz Analytics

---

## Next Steps

1. **Review this document** and provide feedback on UX decisions
2. **Finalize navigation structure** before implementation
3. **Create wireframes** for complex flows if needed
4. **Begin Phase 1 implementation**

---

*Document created: January 11, 2026*  
*Last updated: January 11, 2026*
