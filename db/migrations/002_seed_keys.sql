ALTER TABLE books ADD COLUMN seed_key TEXT;
ALTER TABLE book_notes ADD COLUMN seed_key TEXT;

-- Preserve the original synthetic rows when upgrading an existing shelf.
WITH legacy(seed_key, title, author, added_at) AS (VALUES
  ('left-hand-of-darkness', 'The Left Hand of Darkness', 'Ursula K. Le Guin',
   '2026-05-23T09:00:00Z'::timestamptz),
  ('piranesi', 'Piranesi', 'Susanna Clarke',
   '2026-07-01T09:00:00Z'::timestamptz),
  ('order-of-time', 'The Order of Time', 'Carlo Rovelli',
   '2026-07-13T09:00:00Z'::timestamptz),
  ('station-eleven', 'Station Eleven', 'Emily St. John Mandel',
   '2026-07-19T09:00:00Z'::timestamptz)
)
UPDATE books AS target SET seed_key = legacy.seed_key
FROM legacy
WHERE target.owner_id = 'bookshelf-demo-reader'
  AND target.seed_key IS NULL
  AND target.title = legacy.title
  AND target.author = legacy.author
  AND target.added_at = legacy.added_at
  AND target.id = (
    SELECT min(candidate.id)
    FROM books AS candidate
    WHERE candidate.owner_id = target.owner_id
      AND candidate.seed_key IS NULL
      AND candidate.title = target.title
      AND candidate.author = target.author
      AND candidate.added_at = target.added_at
  );

WITH legacy(book_key, note_key, body, page, created_at) AS (VALUES
  ('left-hand-of-darkness', 'winter-setting',
   'The winter setting does so much work here.', 48,
   '2026-05-25T09:00:00Z'::timestamptz),
  ('left-hand-of-darkness', 'last-chapters',
   'Ended up rereading the last three chapters.', NULL,
   '2026-05-28T09:00:00Z'::timestamptz),
  ('piranesi', 'statues',
   'Keeping a list of the statues as they come up.', 32,
   '2026-07-03T09:00:00Z'::timestamptz)
)
UPDATE book_notes AS target SET seed_key = legacy.note_key
FROM legacy
JOIN books AS parent
  ON parent.owner_id = 'bookshelf-demo-reader'
 AND parent.seed_key = legacy.book_key
WHERE target.book_id = parent.id
  AND target.seed_key IS NULL
  AND target.body = legacy.body
  AND target.page IS NOT DISTINCT FROM legacy.page
  AND target.created_at = legacy.created_at
  AND target.id = (
    SELECT min(candidate.id)
    FROM book_notes AS candidate
    WHERE candidate.book_id = target.book_id
      AND candidate.seed_key IS NULL
      AND candidate.body = target.body
      AND candidate.page IS NOT DISTINCT FROM target.page
      AND candidate.created_at = target.created_at
  );

ALTER TABLE books
  ADD CONSTRAINT books_owner_seed_key_key UNIQUE (owner_id, seed_key);
ALTER TABLE book_notes
  ADD CONSTRAINT book_notes_book_seed_key_key UNIQUE (book_id, seed_key);
