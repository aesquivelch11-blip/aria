# Tomorrow's Tasks Toggle Design Spec

**Date:** 2026-07-19  
**Status:** Approved  
**Target View:** `HomeView.tsx` (`Today's Tasks` surface)

---

## 1. Overview & Objective

Add a segmented toggle (**Today** | **Tomorrow**) to the tasks card header on the Home dashboard (`HomeView.tsx`). This allows users to seamlessly switch between viewing and adding tasks for today and tomorrow without cluttering the screen or leaving the main visual anchor of the dashboard.

---

## 2. UI & Interaction Design

### 2.1 Card Header & Segmented Pill Control
- **Location:** Header of the main task surface in `HomeView.tsx`, aligned with the section title.
- **Component:** Compact 2-option segmented pill toggle (`[ Today | Tomorrow ]`).
- **Styling & Tokens:**
  - Uses Aria's dark/light design tokens: `surface-elevated` container, quiet `border`, and desaturated `accent` text/bg for the active state.
  - Smooth transitions (`duration-200`) on tab selection.
  - Accessible markup (`role="tablist"`, `role="tab"`, `aria-selected`).

### 2.2 Dynamic Content Adaptation
- **Card Title:** Changes dynamically between *"Today's tasks"* and *"Tomorrow's tasks"*.
- **Subheader / Count:** Displays item count for active view (e.g., `N tasks in view`).
- **Task List View:**
  - **Today Tab:** Displays overdue tasks (if any) followed by tasks due today.
  - **Tomorrow Tab:** Displays tasks due tomorrow (sorted by `sort_order`).
- **Quick Task Input:**
  - Placeholder dynamically changes: `"Add a task due today"` vs. `"Add a task due tomorrow"`.
  - Submitting a task on the **Tomorrow** tab creates a task with `due_date` set to tomorrow's local date (`formatLocalDateKey(addLocalDays(new Date(), 1))`).
- **Empty States:**
  - **Today:** *"A clear day — No tasks scheduled for today."*
  - **Tomorrow:** *"Looking ahead — No tasks scheduled for tomorrow."*

---

## 3. Data & Repository Layer

### 3.1 Repository Function
- Add `getTomorrowsTasks()` in `src/db/repositories/tasks.ts`:
  ```ts
  export async function getTomorrowsTasks(): Promise<Task[]> {
    const db = await getDb();
    const tomorrow = formatLocalDateKey(addLocalDays(new Date(), 1));
    return db.select<Task[]>(
      "SELECT * FROM tasks WHERE due_date = $1 AND completed = 0 ORDER BY sort_order",
      [tomorrow],
    );
  }
  ```

### 3.2 HomeView State Management
- Extend `HomeView.tsx` state to store `tomorrowsTasks: Task[]` and `activeTab: 'today' | 'tomorrow'`.
- `loadTasks()` fetches `getTodaysTasks()`, `getOverdueTasks()`, and `getTomorrowsTasks()` concurrently via `Promise.all`.
- Task mutations (marking complete, adding quick task) update state predictably across active lists.

---

## 4. Error Handling & Accessibility

- **Error Handling:** Retains existing `LoadErrorNotice` and inline error states for task operations. Failures in one task list do not crash or reset the view.
- **Accessibility:** High contrast compliance (WCAG AA), screen reader labels, keyboard tab navigation (`Tab`, `Space`/`Enter`, Left/Right arrows).

---

## 5. Verification & Testing Plan

### 5.1 Repository Tests
- Unit test `getTomorrowsTasks()` in `src/db/repositories/tasks.test.ts`.

### 5.2 Component & UI Tests
- Update `HomeView.test.tsx` (or new test file) covering:
  1. Toggle rendering and tab state switching.
  2. Displaying tomorrow's tasks when the **Tomorrow** tab is active.
  3. Quick-adding a task under the **Tomorrow** tab and asserting the `due_date` is tomorrow's local date key.

### 5.3 Automated Design System Checks
- Run `npm run check` (`tsc`, `check:contrast`, `check:tokens`, `check:ui-patterns`, `check:motion`, `vitest`).
