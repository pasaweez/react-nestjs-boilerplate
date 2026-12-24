# Tasks (examples)

The domain language of the boilerplate's examples. All examples use one resource, Task. Core terms (User, Session, API Key, Webhook Endpoint, Delivery, Attempt) are used by every project built on the boilerplate. Spec: [SPEC.md](SPEC.md).

## Language

### Core

**Webhook Endpoint**:
A user's HTTPS URL, with its signing secrets, that receives the events it subscribes to, for example `task.completed`.
_Avoid_: Callback, hook, URL, subscriber
_Relations_: belongs to one user; receives many Deliveries.

**Event**:
A named change, such as `task.completed`, that is sent to Webhook Endpoints as Deliveries.
_Avoid_: Message, notification
_Relations_: raised by one change; leads to one Delivery per subscribed Webhook Endpoint.
_Ambiguous_: Socket.IO also calls its messages events. Say "socket event" for those.

**Delivery**:
One webhook message, from the first attempt until it succeeds or is given up. It is identified by one webhook id.
_Avoid_: Notification, send, attempt, message
_Relations_: carries one Event to one Webhook Endpoint; has one or more Attempts.

**Attempt**:
One try at sending a Delivery.
_Avoid_: Retry, request, call

**Example**:
Code under an `examples/` folder, which an adopter can delete without touching core.
_Avoid_: Demo, sample

**Core**:
Everything that is not an Example. It stays in every project built on the boilerplate.
_Avoid_: Base, framework

### Tasks

**Task**:
A piece of work a user tracks, with a title, a Status, a Due Date and an owner.
_Avoid_: Todo, item, ticket, issue
_Relations_: belongs to one user; has at most one Reminder per Due Date; raises a `task.completed` Event when its Status becomes `done`.

**Status**:
Where a Task stands: `todo`, `doing` or `done`.
_Avoid_: State, stage

**Due Date**:
The time a Task should be done by (`dueAt`).
_Avoid_: Deadline

**Reminder**:
The one `task.reminder` Event before a Task's Due Date.
_Avoid_: Notification, alert
_Relations_: one per Due Date; a new Due Date gets a new Reminder.

## Flagged ambiguities

- "Event" alone means a webhook Event. Say "socket event" for a Socket.IO message.
