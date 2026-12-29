# 용어집

이 프로젝트에서 쓰는 말과, 그 말이 코드에서 어떤 이름인지 정리한다.
대화·커밋·코드 이름은 여기 적힌 말을 쓴다. 새 개념이 생기거나 뜻이 바뀌면 이 파일을 먼저 고친다.

## 캔버스 구조

| 말 | 뜻 | 코드 |
|---|---|---|
| **캔버스** | 노드를 연결해 콘텐츠를 만드는 작업 화면 전체 | React Flow, `App.jsx` |
| **노드** | 캔버스 위의 상자 하나. 입력·프롬프트·생성 등 한 가지 일을 한다 | `src/nodes/` |
| **연결선** | 노드와 노드를 잇는 선. 앞 노드의 결과가 뒤 노드로 넘어간다 | edge |
| **핸들** | 노드 가장자리의 연결 지점. 무엇을 받는지 정해져 있다 (프롬프트·첫 프레임·끝 프레임 등) | `Handle`, `targetHandle` |
| **Step** | 작업 단계. Step 01 = 캐릭터, Step 02 = 이미지, Step 03 = 비디오 | `S01_X`·`S02_X`·`S03_X` 열 |
| **섹션** | 한 Step 의 노드들을 감싸는 배경 상자. 맨 위에 STEP 표시가 있다 | `sectionBackground`, id `bg-s1`·`bg-s2`·`bg-s3` |
| **씬** | 영상 한 컷. Step 02(이미지) + Step 03(비디오) 묶음 하나가 씬 하나다 | `scene`, `sceneOps.js` |
| **씬 추가** | 씬 묶음을 통째로 복제해 아래에 붙이는 것 | `useSceneActions.js` |
| **씬 카드** | 화면 위 씬 바에 있는 씬 하나의 썸네일 카드. 상태 점·승인 표시가 있다 | `SceneCard.jsx`, `SceneNavBar.jsx` |
| **프로젝트** | 캔버스 하나. 폴더로 묶을 수 있다 | `useProjects.js`, `projectList.js` |

## 노드 종류

| 화면 이름 | 하는 일 | 코드 (`type`) |
|---|---|---|
| **연출 입력** (캐릭터·이미지·비디오) | 원하는 캐릭터·장면·영상 연출을 글로 적는다 | `textInput`, 비디오는 `videoDirectionInput` |
| **연출 제안** | 연출 입력 노드 오른쪽 위 Claude 아이콘 버튼을 누르면 노드 안에 펼쳐지는 대화. 나레이션 + 요청을 보내면 Claude 가 연출을 제안하고, 이어서 수정 요청을 할 수 있다. '적용'을 눌러야 연출 입력에 들어간다 | `SuggestionPanel.jsx`, `data.suggestChat`·`data.suggestNarration` |
| **스타일 앵커** | 모든 프롬프트에 공통으로 들어갈 그림체·영상 스타일. 이미지 앵커 / 비디오 앵커 두 칸 | `styleAnchorInput` |
| **Claude 노드** | 연출 입력 + 앵커 → Claude 가 생성용 영어 프롬프트를 쓰고, 같은 노드에서 검토한다. 생성하지 않고 '직접 입력'으로 프롬프트를 써 넣을 수도 있다 (직접 수정·한국어 번역 보기·**피드백으로 고치기**). '↺ 처음부터 다시 생성'은 연출 입력부터 새로 쓰는 것. 화면 제목은 '○○ 프롬프트 생성' | `claudeNode`, 프롬프트는 `data.prompt`, 종류는 `promptType` |
| **피드백으로 고치기** | Claude 노드 아래쪽에 펼쳐지는 대화. 고칠 점을 보내면 Claude 가 고친 프롬프트를 제안하고, 다시 제안·한국어로 보기를 할 수 있다. '적용'을 눌러야 프롬프트가 바뀐다 | `FeedbackChat.jsx`, `data.feedbackChat` |
| ~~리뷰 노드~~ | 2026-12-29 Claude 노드에 합쳐져 없어졌다. 옛 프로젝트는 열 때 자동으로 합쳐진다 (프롬프트 승인 버튼도 없어짐) | `mergeReviewIntoClaude` |
| **이미지 생성** / **비디오 생성** | Higgsfield 로 실제 이미지·영상을 만든다 | `higgsfieldNode` (`data.type` 이 `image`/`video`) |
| **참조 이미지** | 파일이나 주소로 이미지를 직접 넣는 노드. 넣은 이미지를 캐릭터로 저장할 수 있다 | `referenceImage` |

## 생성에 쓰는 재료

| 말 | 뜻 | 코드 |
|---|---|---|
| **캐릭터** | 저장해 둔 인물 이미지. 이미지 생성 때 참조로 넣는다. 프로젝트마다 따로 있다 | `characters`, `CharactersContext` |
| **캐릭터 참조** | 이미지 생성에 캐릭터를 참조 이미지로 넣는 것. 끌 수 있다 | `noCharRef` (끄면 true) |
| **제품 이미지** | 화면 오른쪽 📦 패널의 이미지. **모든 프로젝트에서 공유**한다 | `assets`, `AssetsContext`, `AssetsPanel.jsx` |
| **엘리먼트** | Higgsfield 계정에 등록한 인물·장소·소품. 프롬프트에 `@이름`으로 부른다 | `elements`, `server/higgsfieldElements.js` |
| **첫 프레임** / **끝 프레임** | 영상의 시작·끝 장면으로 쓸 이미지. 보통 Step 02 이미지가 첫 프레임이 된다 | `start_image`·`end_image`, `firstFrame…`·`endFrame…` |
| **레퍼런스** (비디오) | 첫 프레임 대신 여러 이미지를 참고만 하게 넣는 방식 (Seedance·Happy Wan·Kling 4.5) | `mediasPayload`, 역할 `image` |
| **방식** | Happy Wan·Kling 4.5 에서 첫 프레임 / 레퍼런스 중 고르는 설정. Happy Wan 은 새로 고르면 레퍼런스로 시작한다. 생성 기본값에서도 고를 수 있다 | `wanFrameMode` |

## 멘션 (@)

| 말 | 뜻 | 코드 |
|---|---|---|
| **멘션** | 프롬프트 안의 `@이름`. 엘리먼트나 첨부 이미지를 가리킨다 | `mentions.js` |
| **@이름** (엘리먼트) | 서버가 생성 직전에 `<<<엘리먼트id>>>` 로 바꿔 보낸다 | `resolveElementMentions` |
| **@image1, @image2…** | 첨부한 참조 이미지의 순서 번호. 노드가 실제로 붙이는 순서와 같아야 한다 | `frameItems.js` |
| **@StartFrame / @EndFrame** | Kling 의 시작·끝 프레임. **띄어쓰기 없이** 써야 인식된다 | `START_FRAME_MENTION` |

## 생성과 결과

| 말 | 뜻 | 코드 |
|---|---|---|
| **생성 기본값** | 새 생성 노드에 들어갈 모델·화질·비율 등의 기본 설정. 화면 위 ⚙ 버튼 | `DefaultsModal.jsx`, `DEFAULT_PROJ_DEFAULTS` |
| **작업 번호** | Higgsfield 가 생성 요청마다 주는 번호. 이걸로 결과를 기다린다 | `jobId` |
| **폴링** | 작업 번호로 5초마다 결과가 나왔는지 묻는 것 | `pollJob.js` |
| **느림** | 영상 10분·이미지 5분이 지나도 안 끝난 상태. 계속 기다린다 | status `slow` |
| **결과 이력** | 한 노드에서 여러 번 생성한 결과들. ‹ › 로 넘겨 본다 | `resultHistory`, `resultIndex` |
| **결과 승인** | 생성 결과 아래 '✓ 승인' 버튼. 비디오 결과를 승인하면 씬 카드에 초록 테두리가 생긴다 | 생성 노드의 `approved` |
| **차단** | Higgsfield 가 콘텐츠 정책으로 생성을 거절한 것 | `blockCode`, 응답 422 |
| **프롬프트 안전하게 수정** | 차단됐을 때 Claude 가 문제 될 부분만 고쳐 주는 기능 | `safetyFix.js`, `SafetyFixModal.jsx` |
| **크레딧** (💎) | Higgsfield 생성 비용. 노드·프로젝트·폴더별로 합산해 보여준다 | `creditsUsed`, `higgsfieldCredits.js` |

## 계정·서버

| 말 | 뜻 | 코드 |
|---|---|---|
| **로그인** | Google 계정으로 Supabase 에 로그인. 허용된 이메일만 쓸 수 있다 | `AuthContext.jsx`, 서버 `ALLOWED_EMAILS` |
| **Higgsfield 토큰** | 서버가 Higgsfield 를 부를 때 쓰는 열쇠. 계정 하나를 팀이 같이 쓴다 | `HIGGSFIELD_API_KEY`, `app_config` 테이블 |
| **재인증** | Higgsfield 토큰이 둘 다 만료됐을 때 로컬 서버로 다시 로그인하는 것 | `/auth/higgsfield/start` |
| **업데이트 내역** | 화면 아래 버전 표시를 누르면 나오는 변경 목록 | `server/changelog.json`, `ChangelogModal.jsx` |
| **데스크톱 앱** | 같은 화면을 맥·윈도우 앱으로 감싼 것 | `desktop/` |

## 헷갈리기 쉬운 것

- **"이미지 생성"이 두 개다.** Step 01 의 *캐릭터 생성* 노드도 코드에서는 이미지 생성 노드(`higgsfieldNode`, `type: 'image'`)다. 구분할 때는 노드 id(`higgsfieldChar` / `higgsfieldImage`)를 본다.
- **캐릭터와 엘리먼트는 다르다.** 캐릭터는 이 앱에 저장한 이미지(프로젝트별), 엘리먼트는 Higgsfield 계정에 등록한 것(팀 공유)이다.
- **캐릭터와 제품 이미지도 다르다.** 캐릭터는 프로젝트별, 제품 이미지는 모든 프로젝트 공유다.
- **"재생성"이 두 가지다.** Claude 노드의 *처음부터 다시 생성*(연출 입력으로 새로 씀)과 *피드백으로 고치기*(지금 프롬프트를 고침). 승인은 이제 생성 노드의 *결과 승인* 하나뿐이다 — 씬 카드의 초록 테두리는 그 씬 비디오 생성 노드의 결과 승인 (`vidApproved`).
