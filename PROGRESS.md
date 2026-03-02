# Vibe TODO — Progress Tracker

## Status Legend
- `[ ]` Not started
- `[~]` In progress
- `[x]` Complete
- `[!]` Blocked

---

## Phase 0: Foundation (Sequential)

| # | Task | Status | Agent | Branch |
|---|---|---|---|---|
| 0.1 | Scaffold Vite project (react-swc-ts) | `[ ]` | — | `main` |
| 0.2 | Install all dependencies | `[ ]` | — | `main` |
| 0.3 | Configure Tailwind v4 with Vite plugin | `[ ]` | — | `main` |
| 0.4 | Create all `src/types/` files | `[ ]` | — | `main` |
| 0.5 | Create store skeleton (index + all slices with stubs) | `[ ]` | — | `main` |
| 0.6 | Create `src/lib/constants.ts` (default board layout) | `[ ]` | — | `main` |
| 0.7 | Set up router in App.tsx (`/` and `/share` routes) | `[ ]` | — | `main` |
| 0.8 | Create AppPage.tsx with view-mode stubs | `[ ]` | — | `main` |
| 0.9 | Push foundation to main, create feature branches | `[ ]` | — | `main` |

---

## Phase 1: Parallel Feature Development

### Agent A — Foundation + Task CRUD + List View
**Branch:** `feature/foundation-list-view`
**Worktree:** TBD

| # | Task | Status | Notes |
|---|---|---|---|
| A.1 | Implement taskSlice (full CRUD, reorder, dependency queries) | `[ ]` | |
| A.2 | Implement boardSlice (move, reorder) | `[ ]` | |
| A.3 | Implement uiSlice (viewMode, theme, filters) | `[ ]` | |
| A.4 | Common components (Button, Modal, Badge, DatePicker, PrioritySelect) | `[ ]` | |
| A.5 | Layout components (AppShell, Header, ViewToggle) | `[ ]` | |
| A.6 | Task components (TaskForm, TaskCard, TaskDetail, DependencySelector) | `[ ]` | |
| A.7 | ListView + ListGroup + SortableTaskItem with DnD reorder | `[ ]` | |
| A.8 | Hooks (useTasks, useFilteredTasks, useDragAndDrop) | `[ ]` | |
| A.9 | Unit tests for store slices and taskUtils | `[ ]` | |

### Agent B — Kanban Board View
**Branch:** `feature/board-view`
**Worktree:** TBD

| # | Task | Status | Notes |
|---|---|---|---|
| B.1 | BoardView container | `[ ]` | |
| B.2 | BoardColumn (droppable + sortable) | `[ ]` | |
| B.3 | SortableBoardCard wrapper | `[ ]` | |
| B.4 | ColumnHeader (title + task count) | `[ ]` | |
| B.5 | Multi-container DnD (cross-column + within-column) | `[ ]` | |
| B.6 | Board-to-status sync (moving card updates task.status) | `[ ]` | |
| B.7 | useBoard hook | `[ ]` | |
| B.8 | Tests for board interactions | `[ ]` | |

### Agent C — Timeline View + Dependency Visualization
**Branch:** `feature/timeline-view`
**Worktree:** TBD

| # | Task | Status | Notes |
|---|---|---|---|
| C.1 | TimelineView container | `[ ]` | |
| C.2 | TimelineGrid (date axis rendering) | `[ ]` | |
| C.3 | TimelineRow (task bars positioned by due date) | `[ ]` | |
| C.4 | DependencyArrows (SVG overlay with bezier curves) | `[ ]` | |
| C.5 | TimelineControls (zoom, scroll, today button) | `[ ]` | |
| C.6 | useTimelineLayout hook (position/width calculations) | `[ ]` | |
| C.7 | Dependency graph utilities (cycle detection, traversal) | `[ ]` | |
| C.8 | Tests for layout algorithm and cycle detection | `[ ]` | |

### Agent D — Theming + URL Sharing
**Branch:** `feature/theme-share`
**Worktree:** TBD

| # | Task | Status | Notes |
|---|---|---|---|
| D.1 | Theme CSS variables (5 themes in index.css) | `[ ]` | |
| D.2 | themeConfig.ts (definitions) | `[ ]` | |
| D.3 | ThemePicker component | `[ ]` | |
| D.4 | useTheme hook (applies class to html element) | `[ ]` | |
| D.5 | shareCodec.ts (lz-string encode/decode) | `[ ]` | |
| D.6 | ShareButton component | `[ ]` | |
| D.7 | SharePage + ShareView + ShareBanner (read-only rendering) | `[ ]` | |
| D.8 | useShareUrl hook | `[ ]` | |
| D.9 | Tests for shareCodec roundtrip | `[ ]` | |

---

## Phase 2: Integration Merge

| # | Task | Status | Agent | Notes |
|---|---|---|---|---|
| 2.1 | Merge `feature/foundation-list-view` -> main | `[ ]` | A | First merge |
| 2.2 | Rebase + merge `feature/board-view` -> main | `[ ]` | B | After A |
| 2.3 | Rebase + merge `feature/timeline-view` -> main | `[ ]` | C | After A |
| 2.4 | Rebase + merge `feature/theme-share` -> main | `[ ]` | D | After A |
| 2.5 | Integration testing (all views + theme + share) | `[ ]` | All | |

---

## Phase 3: Polish & Cross-Feature

| # | Task | Status | Agent | Notes |
|---|---|---|---|---|
| 3.1 | Share view renders board + timeline (not just list) | `[ ]` | D | After B+C merged |
| 3.2 | Dependency cycle detection UX in DependencySelector | `[ ]` | A/C | |
| 3.3 | Keyboard accessibility for DnD | `[ ]` | B | |
| 3.4 | Responsive design pass | `[ ]` | A | |
| 3.5 | Empty/loading states for all views | `[ ]` | Any | |

---

## Phase 4: Final QA

| # | Task | Status | Agent | Notes |
|---|---|---|---|---|
| 4.1 | Full test suite passes (`vitest`) | `[ ]` | Any | |
| 4.2 | Lint passes (`eslint`) | `[ ]` | Any | |
| 4.3 | Final merge to main + tag v1.0 | `[ ]` | Lead | |

---

## Architecture Quick Reference

```
src/
  types/          — Task, Board, Theme, View, Share interfaces
  store/          — Zustand store (taskSlice, boardSlice, uiSlice)
  lib/            — shareCodec, taskUtils, dateUtils, themeConfig, constants
  hooks/          — useTasks, useBoard, useTheme, useShareUrl, etc.
  components/
    common/       — Button, Modal, Badge, DatePicker, PrioritySelect
    layout/       — AppShell, Header, ViewToggle, ThemePicker
    task/         — TaskForm, TaskCard, TaskDetail, DependencySelector
    list/         — ListView, ListGroup, SortableTaskItem
    board/        — BoardView, BoardColumn, SortableBoardCard
    timeline/     — TimelineView, TimelineRow, TimelineGrid, DependencyArrows
    share/        — ShareButton, ShareView, ShareBanner
  pages/          — AppPage, SharePage
```

**Tech:** Vite + React 19 + TypeScript + Tailwind v4 + Zustand + @dnd-kit + lz-string + date-fns + nanoid + react-router + lucide-react
