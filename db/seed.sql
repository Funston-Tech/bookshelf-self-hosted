DO $$
BEGIN
  IF nullif(current_setting('bookshelf.seed_owner', true), '') IS NULL THEN
    RAISE EXCEPTION 'bookshelf.seed_owner must be set before seeding';
  END IF;
END
$$;

INSERT INTO books (owner_id, title, author, status, rating, added_at, seed_key)
SELECT current_setting('bookshelf.seed_owner'), seed.title, seed.author,
       seed.status, seed.rating, seed.added_at, seed.seed_key
FROM (VALUES
  ('left-hand-of-darkness', 'The Left Hand of Darkness', 'Ursula K. Le Guin',
   'finished', 5, '2026-05-23T09:00:00Z'::timestamptz),
  ('piranesi', 'Piranesi', 'Susanna Clarke',
   'reading', NULL, '2026-07-01T09:00:00Z'::timestamptz),
  ('order-of-time', 'The Order of Time', 'Carlo Rovelli',
   'want-to-read', NULL, '2026-07-13T09:00:00Z'::timestamptz),
  ('station-eleven', 'Station Eleven', 'Emily St. John Mandel',
   'want-to-read', NULL, '2026-07-19T09:00:00Z'::timestamptz)
) AS seed(seed_key, title, author, status, rating, added_at)
ON CONFLICT (owner_id, seed_key) DO NOTHING;

INSERT INTO book_notes (book_id, body, page, created_at, seed_key)
SELECT books.id, seed.body, seed.page, seed.created_at, seed.note_key
FROM (VALUES
  ('left-hand-of-darkness', 'winter-setting',
   'The winter setting does so much work here.', 48,
   '2026-05-25T09:00:00Z'::timestamptz),
  ('left-hand-of-darkness', 'last-chapters',
   'Ended up rereading the last three chapters.', NULL,
   '2026-05-28T09:00:00Z'::timestamptz),
  ('piranesi', 'statues',
   'Keeping a list of the statues as they come up.', 32,
   '2026-07-03T09:00:00Z'::timestamptz)
) AS seed(book_key, note_key, body, page, created_at)
JOIN books
  ON books.owner_id = current_setting('bookshelf.seed_owner')
 AND books.seed_key = seed.book_key
ON CONFLICT (book_id, seed_key) DO NOTHING;
