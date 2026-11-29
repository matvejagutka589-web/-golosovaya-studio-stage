CREATE TABLE studio_metrics (
  day TEXT NOT NULL,
  source TEXT NOT NULL CHECK(source IN ('direct','tiktok')),
  event TEXT NOT NULL CHECK(event IN ('visit','start','ready','download')),
  total INTEGER NOT NULL DEFAULT 0 CHECK(total >= 0),
  PRIMARY KEY (day, source, event)
);
