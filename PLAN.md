# Plan: Vibe TODO — React GTD Application

## Context

Build a greenfield React TODO / Get Things Done app with local storage persistence. The app supports three views (list, kanban board, timeline), multiple themes, URL-based read-only sharing, drag-and-drop, task priorities, due dates, and inter-task dependencies with visual links.

The project directory (`/Users/guillaumedore/Dev/test/vibe-todo`) is empty. No existing code.

---

## Tech Stack

| Category | Library | Why |
|---|---|---|
| Build | Vite 6.x + `react-swc-ts` template | Fast HMR, TypeScript out of the box |
| UI | React 19, TypeScript 5.7 | Latest stable |
| Styling | Tailwind CSS v4 + `@tailwindcss/vite` | Utility-first, theme via CSS custom properties |
| State | Zustand 5.x + immer middleware | Simple, built-in `persist` for localStorage |
| Drag & Drop | @dnd-kit/core 6.3 + @dnd-kit/sortable 8.0 | Battle-tested for kanban + sortable lists |
| URL Sharing | lz-string 1.5 | Compress JSON to URI-safe base64 |
| Dates | date-fns 4.x | Tree-shakeable, immutable |
| IDs | nanoid 5.x | Compact, URL-friendly |
| Routing | react-router 7.x | `/` app route + `/share?data=...` route |
| Icons | lucide-react | Tree-shakeable SVG icons |
| Timeline | Custom SVG | No heavy charting library needed |
| Testing | vitest + @testing-library/react + jsdom | Native Vite integration |

---

## Data Model (src/types/)

**Task:** `id`, `title`, `description`, `status` (todo/in-progress/done/archived), `priority` (0-4 enum), `dueDate` (ISO string | null), `dependsOn` (TaskId[]), `sortOrder` (number), `createdAt`, `updatedAt`

**BoardColumn:** `id`, `title`, `status` (maps to TaskStatus), `taskIds` (ordered)

**SharePayload:** version field + abbreviated task fields for compact URLs

---

## Store Design (Zustand with slices)

- **taskSlice** — CRUD, reorder, dependency queries. Tasks stored as `Record<TaskId, Task>` for O(1) lookup.
- **boardSlice** — column layout, move/reorder within board.
- **uiSlice** — viewMode, theme, editing state, filters.
- Persisted to localStorage via `zustand/middleware/persist` with `partialize`.

---

## Component Architecture

```
src/
  types/          — All TypeScript interfaces (shared foundation)
  store/          — Zustand store + slices
  lib/            — Utilities (shareCodec, taskUtils, dateUtils, themeConfig, constants)
  hooks/          — Custom hooks (useTasks, useBoard, useTheme, useShareUrl, etc.)
  components/
    common/       — Button, Modal, Badge, DatePicker, PrioritySelect, EmptyState
    layout/       — AppShell, Header, ViewToggle, ThemePicker
    task/         — TaskForm, TaskCard, TaskDetail, DependencySelector, badges
    list/         — ListView, ListGroup, SortableTaskItem
    board/        — BoardView, BoardColumn, SortableBoardCard, ColumnHeader
    timeline/     — TimelineView, TimelineRow, TimelineGrid, DependencyArrows, Controls
    share/        — ShareButton, ShareView, ShareBanner
  pages/          — AppPage, SharePage
  App.tsx         — Router
  main.tsx        — Entry
  index.css       — Tailwind directives + theme CSS variables
```

---

## Theming

5 themes (light, dark, ocean, forest, sunset) via CSS custom properties on `<html>`. Class-based switching: `.theme-dark`, `.theme-ocean`, etc. `useTheme` hook applies the class as a side effect.

---

## URL Sharing

Encode: `tasks -> SharePayload (abbreviated keys) -> JSON.stringify -> lz-string compressToEncodedURIComponent -> URL param`
Decode: reverse. Version field (`v: 1`) for forward compatibility. Read-only view at `/share?data=...`.

---

## Parallel Work Streams (4 agents)

### Phase 0: Foundation (Agent A, sequential)
- Scaffold Vite project, install deps, configure Tailwind
- Create all `src/types/` files
- Create store skeleton with all slice imports and stubs
- Set up router with `/` and `/share` (placeholder) routes
- Create `AppPage.tsx` with view-mode stubs ("Board coming soon", "Timeline coming soon")
- Push to `main`, create feature branches

### Phase 1: Parallel Development (all agents)

| Agent | Branch | Scope | Blocked By |
|---|---|---|---|
| **A** | `feature/foundation-list-view` | Types, store impl, common components, TaskCard, TaskForm, ListView with DnD reorder, filters | Nothing |
| **B** | `feature/board-view` | BoardView, BoardColumn, multi-container DnD, board-to-status sync | Phase 0 |
| **C** | `feature/timeline-view` | TimelineView, date grid, task bars, SVG dependency arrows, layout algo | Phase 0 |
| **D** | `feature/theme-share` | Theme CSS + ThemePicker, shareCodec, ShareButton, SharePage | Phase 0 |

### Phase 2: Integration Merge (sequential)
1. Merge A -> main (defines shared components)
2. Rebase B onto main, merge
3. Rebase C onto main, merge
4. Rebase D onto main, merge
5. Integration testing

### Phase 3: Polish
- Share view renders all three view types (D, after B+C merge)
- Dependency cycle detection UX
- Keyboard accessibility for DnD
- Responsive design pass
- Empty/loading states

### Phase 4: Final QA
- Full test suite, eslint, final merge, tag v1.0

---

## Verification

1. `npm run dev` — app starts, can create/edit/delete tasks
2. Switch between List / Board / Timeline views
3. Drag tasks to reorder in list, drag between columns in board
4. Set priorities, due dates, dependencies — verify persistence after refresh
5. Click Share — verify URL generated, open in new tab, read-only view renders
6. Switch themes — verify all views respect the theme
7. Timeline shows task bars at correct dates with dependency arrows
8. `npm run test` — all tests pass
9. `npm run lint` — no errors
