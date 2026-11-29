/**
 * Shared privacy filter for historical MESSINHO context.
 * Current user messages remain available for the requested turn; historical
 * sensitive content is excluded from derived context and model prompts.
 */
export const MESSINHO_SENSITIVE_CONTEXT_VERSION = '1.0.0';

const SENSITIVE_MEMORY_PATTERN = /(?:passw(?:ort|ord)|api[ _-]?key|access[ _-]?token|secret|private[ _-]?key|krank(?:heit|en)?|diagnos(?:e|ed)|medikament|therapie|depress(?:ion|iv)|diabetes|blutdruck|religion|muslim|islam|christ(?:entum|lich)|j[uü]disch|polit(?:ik|ische partei)|wahlentscheidung|ethn(?:ie|isch)|sexuell(?:e|er)? orientierung|homosexuell|straf(?:tat|verfahren)|vorstrafe)/iu;

export function isSensitiveMessinhoMemoryText(value) {
  return SENSITIVE_MEMORY_PATTERN.test(String(value ?? ''));
}
