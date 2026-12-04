# Database diagrammasi

To'liq sxema: [`server/src/db/schema.sql`](../server/src/db/schema.sql)

```mermaid
erDiagram
  users ||--o{ tokens : "sessiya va tasdiqlash"
  users ||--o{ favorites : "sevimli"
  users ||--o{ ratings : "baho"
  users ||--o{ comments : "izoh"
  users ||--o{ watch_progress : "tarix"
  users ||--o{ notifications : "xabar"
  users ||--o{ downloads : "yuklash"
  users ||--o{ reports : "shikoyat"
  movies ||--o{ favorites : "sevimli"
  movies ||--o{ ratings : "baho"
  movies ||--o{ comments : "izoh"
  movies ||--o{ watch_progress : "tarix"
  movies ||--o{ downloads : "yuklash"
  movies ||--o{ views_log : "korish"
  movies ||--o{ video_sources : "sifat"
  movies ||--o{ subtitles : "subtitr"
  movies ||--o{ movie_genres : "janr"
  genres ||--o{ movie_genres : "kino"
  comments ||--o{ comments : "javob"
  comments ||--o{ reports : "shikoyat"

  users {
    int id PK
    text email UK
    text password_hash
    text role
    boolean is_blocked
    boolean email_verified
    bigint telegram_id UK
  }
  movies {
    int id PK
    text slug UK
    text title
    int year
    text telegram_file_id
    boolean is_hidden
    int views
    numeric rating_avg
  }
  favorites {
    int user_id PK
    int movie_id PK
  }
  ratings {
    int user_id PK
    int movie_id PK
    int score
  }
  comments {
    int id PK
    int parent_id FK
    text body
  }
  channels {
    int id PK
    text chat_id UK
    text invite_url
    boolean is_active
  }
  bot_users {
    bigint telegram_id PK
    text username
  }
```
