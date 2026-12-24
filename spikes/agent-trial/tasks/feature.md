Add bookmarks as a new core feature. It is not an example.

- A signed-in user saves a link: `url` (http or https, at most 2000 characters) and an optional `title` (at most 200 characters). Users see and delete only their own bookmarks.
- Routes: `GET /v1/bookmarks` (newest first), `POST /v1/bookmarks`, `DELETE /v1/bookmarks/:id`. A bookmark in a response has `id`, `url`, `title` (`null` when there is none) and `createdAt`. The same user cannot save the same `url` twice: 409.
- Page `/bookmarks`, with a link "Bookmarks" in the navigation. A form with the fields "URL" and "Title" and the button "Add". A list in which the title, or the URL when there is no title, links to the page. Each row has a "Delete" button that deletes at once, with no question.
- Once a day, the job `delete-old-bookmarks` deletes bookmarks that were saved more than 365 days ago. The environment variable `BOOKMARK_RETENTION_DAYS` changes the number of days.
- Add tests.
