// 피드백으로 고치기 대화의 순수 계산 (화면은 src/nodes/chat/FeedbackChat.jsx)
//   data.feedbackChat : [{ role: 'user', text, images?, retry? } | { role: 'claude', text, ko? }]
//   data.feedbackLast : { prompt, base, text, images } — 마지막 요청을 보낼 때의 프롬프트·고친 대상·요청 내용

const MAX_SAVED = 12     // 노드에 남기는 말 수 (제안 하나가 프롬프트 전체라 길다)
const MAX_REQUESTS = 6   // Claude 에게 보내는 이전 요청 수

export const FEEDBACK_SYSTEM = 'You are refining an AI image/video generation prompt based on user feedback. Preserve the original structure and what works well — apply only the requested changes. Output the revised English prompt only, no explanations, no preamble.'

const lastSuggestion = chat => chat.findLast(m => m.role === 'claude')

// 이번 피드백으로 고칠 대상. 직전 제안 뒤로 프롬프트가 그대로면 그 제안을 이어서 고치고,
// 제안을 적용했거나 프롬프트가 바뀌었으면 지금 프롬프트를 고친다
export function feedbackBase(chat, last, prompt) {
  const suggestion = lastSuggestion(chat)
  return suggestion && last?.prompt === prompt ? suggestion.text : prompt
}

// 지금 프롬프트와 이어지는 대화일 때만 이전 요청을 같이 보낸다
export function earlierRequests(chat, last, prompt) {
  const related = last?.prompt === prompt || chat.some(m => m.role === 'claude' && m.text === prompt)
  if (!related) return []
  return chat.filter(m => m.role === 'user' && m.text).slice(-MAX_REQUESTS).map(m => m.text)
}

export function buildFeedbackMessage({ base, text, earlier = [], previous, charLimit }) {
  return [
    `Original prompt:\n${base}`,
    earlier.length ? `Earlier feedback, for context only (newest last):\n${earlier.map(t => `- ${t}`).join('\n')}` : '',
    `User feedback:\n${text || '(see the attached reference images)'}`,
    previous ? `Your previous revision was not what the user wanted. Apply the same feedback in a clearly different way:\n${previous}` : '',
    charLimit ? `Keep the whole prompt under ${charLimit} characters.` : '',
  ].filter(Boolean).join('\n\n')
}

export const appendTurn = (chat, user, answer) =>
  [...chat, user, { role: 'claude', text: answer }].slice(-MAX_SAVED)
