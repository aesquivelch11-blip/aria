# Aria — Databases Context

Aria's Database feature: user-created, Notion-style typed tables (e.g. Books, Subscriptions) used to track life — deliberately simpler than Notion (see ADR-0001).

## Language

**Database**:
A user-created, named collection of rows with a fixed set of typed columns (e.g. Books, Subscriptions). The unit users create, rename, duplicate, and delete.
_Avoid_: table (reserve for the on-screen grid), store (that's the file), collection.

**Row**:
One entry in a Database (a single book, a single subscription).
_Avoid_: record, entry — "row" everywhere in the UI and code.

**Column**:
One typed field shared by every row of a Database (Author, Status, Price). Each column has exactly one column type.
_Avoid_: property, field.

**Cell**:
The value at one row × column intersection. Empty when nothing has been entered.

**Column type**:
The kind of data a column holds: text, number, date, select, multi_select, checkbox, url, currency, rating, or relation.

**Select option**:
One of the fixed choices a select or multi_select column offers. Options have a label and a color; cells store the option's id, so renaming an option never touches cell data.

**Relation**:
A column type that links a row outward to an Aria entity — a note, task, project, goal, checkpoint, or mission. Relations are one-way: they are read from the database side, and target entities never show their inbound links (ADR-0003).

**View**:
A saved way of looking at a Database — a table or a board — with its own filters, sort, visible columns, and (on boards) card properties. Every database has at least one view.

**Board view**:
A kanban view of a Database, grouped by exactly one select column; cards are arranged by hand. Board views have no sort (ADR-0002).

**Manual row order**:
The hand-arranged order of rows when no sort is applied. One shared concept: reordering in the table is the same order the board uses, and vice versa (ADR-0002).

**The store**:
The app's single SQLite file (aria.db) that holds everything, including Databases.
_Avoid_: database — when referring to the file.

### Calendar

**Event**:
A calendar item shown on the Calendar board, whether created in Aria or synced from Google Calendar. All user-facing copy uses "event".
_Avoid_: entry — "entry" remains the internal write-path name only (`calendar_entries` table, `CalendarEntryForm`, `createCalendarEntry`).


### Home

**Day overview**:
The selected-day Home surface that presents its tasks, schedule, and due reminders together. It has Today and Tomorrow tabs.
_Avoid_: summary card, dashboard.