# API 흐름: 프롬프트 → 생성 → 결과

캔버스에서 이미지·영상을 만들 때 요청이 오가는 순서입니다.

- 기준 커밋: `fc57707` (2026-12-23)
- 코드가 바뀌면 이 그림도 함께 고쳐야 합니다.

```mermaid
sequenceDiagram
    autonumber
    participant C as 캔버스<br/>(React · apiFetch)
    participant S as Express 서버<br/>(Railway)
    participant A as Supabase Auth
    participant CL as Claude API
    participant H as Higgsfield MCP

    rect rgba(120,160,255,0.08)
    Note over C,CL: ① 프롬프트 생성
    C->>S: POST /api/claude/generate (Bearer 토큰)
    Note right of C: 10MB 넘으면 보내기 전 차단
    S->>A: getUser(token)
    A-->>S: email
    Note over S,A: 60초 캐시 · 허용 이메일 아니면 403
    S->>CL: messages.create (system 프롬프트 캐시)
    CL-->>S: text + usage
    S-->>C: { text }
    end

    rect rgba(255,180,80,0.08)
    Note over C,H: ② 생성 요청 제출
    C->>S: POST /api/higgsfield/video · image
    S->>H: show_reference_elements
    H-->>S: 엘리먼트 목록
    Note over S: @이름 → <<<id>>> 변환
    S->>H: generate_video / generate_image
    alt Higgsfield 토큰 만료 (401)
        S->>H: refresh token으로 갱신 후 재시도
    end
    H-->>S: jobId
    S-->>C: { jobId } (크레딧 부족 402 · 차단 422)
    end

    rect rgba(80,200,160,0.08)
    Note over C,H: ③ 결과 기다리기 (5초마다 폴링)
    loop resultUrl 또는 error가 올 때까지
        C->>S: GET /api/higgsfield/status/:jobId
        S->>H: job_status
        H-->>S: 상태 + 결과 URL
        S-->>C: { resultUrl } 또는 { error }
    end
    Note over C: 완료 → 노드에 결과 표시 · 연결된 노드로 전달
    end
```

## 그림에 다 담지 못한 규칙

- **로그인 확인은 모든 `/api` 요청에 적용됩니다.** 그림에는 ①에만 그렸지만 ②·③도 같습니다. `/api/version`, `/api/download`, `/api/auth/check`만 예외입니다.
- **로그인이 만료되면 한 번 더 시도합니다.** 서버가 401을 주면 캔버스가 Supabase 세션을 갱신해서 다시 보냅니다.
- **Higgsfield 토큰은 서버 하나가 관리합니다.** 토큰은 Supabase `app_config`에 저장됩니다. 두 토큰이 모두 만료되면 로컬 서버의 `/auth/higgsfield/start`에서 다시 인증해야 합니다.
- **상태 확인 중 오류는 실패가 아닙니다.** ③에서 401이나 5xx 응답이 오면 계속 기다립니다. 영상은 10분, 이미지는 5분이 지나면 노드를 `slow`로 표시합니다.

## 관련 코드

| 단계 | 위치 |
|---|---|
| 요청 보내기·토큰 재시도 | `src/lib/config.js` (`apiFetch`) |
| 로그인 확인 미들웨어 | `server/auth.js` (`requireLogin`) |
| Claude 호출 | `server/routes/claude.js` (`POST /api/claude/generate`) |
| 엘리먼트 변환 | `server/higgsfieldElements.js` |
| 이미지·영상 생성 | `server/routes/higgsfieldGenerate.js` (`POST /api/higgsfield/image`, `/video`) |
| Higgsfield 호출·토큰 갱신 | `server/higgsfieldMcp.js` (`callHiggsfieldMCP`), `server/higgsfieldAuth.js` (`refreshHiggsfieldToken`) |
| 상태 확인 | `server/routes/higgsfieldGenerate.js` (`GET /api/higgsfield/status/:jobId`) |
| 폴링 | `src/lib/pollJob.js`, `src/hooks/useHiggsfieldGenerate.js` |
