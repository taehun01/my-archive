-- 기록 하나(record:<id>)와 카테고리 목록(categories)을 한 줄씩 둔다.
CREATE TABLE items (
  key TEXT PRIMARY KEY,
  -- 화면에서 쓰는 JSON 그대로. 지운 기록은 NULL로 남겨 다른 기기에 알린다.
  data TEXT,
  -- 기기에서 고친 시각(ms). 더 늦은 쪽이 남는다.
  updated_at INTEGER NOT NULL,
  -- 서버가 받은 순서. 기기는 마지막으로 받은 번호 뒤만 가져간다.
  seq INTEGER NOT NULL
);
CREATE INDEX items_seq ON items (seq);
