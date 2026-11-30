/**
 * Shared privacy filter for historical MESSINHO context.
 * Current user messages remain available for the requested turn; historical
 * sensitive content is excluded from derived context and model prompts.
 */
export const MESSINHO_SENSITIVE_CONTEXT_VERSION = '1.0.0';

const SENSITIVE_MEMORY_PATTERN = /(?:passw(?:ort|ord)|api[ _-]?key|access[ _-]?token|secret|private[ _-]?key|krank(?:heit|en)?|diagnos(?:e|ed)|medikament|therapie|depress(?:ion|iv)|diabetes|blutdruck|maladie|diagnostic|médicament|traitement|dépression|diabète|tension[ _-]?artérielle|enfermedad|diagnóstico|medicamento|tratamiento|depresión|presión[ _-]?arterial|religion|religión|muslim|musulman(?:e|a)?|musulmán(?:a)?|islam|christ(?:entum|lich)|chrétien(?:ne)?|cristian(?:o|a)|j[uü]disch|juif(?:ve)?|judí[oa]|parti[ _-]?politique|politique|élection|vote|política|partido[ _-]?político|elección|voto|polit(?:ik|ische partei)|wahlentscheidung|ethn(?:ie|isch)|ethnie|ethnique|etnia|étnic[oa]|sexuell(?:e|er)? orientierung|orientation[ _-]?sexuelle|orientación[ _-]?sexual|homosexuell|homosexuel(?:le)?|homosexual|antécédents[ _-]?judiciaires|casier[ _-]?judiciaire|procès|crime|antecedentes[ _-]?penales|historial[ _-]?delictivo|delito|juicio|straf(?:tat|verfahren)|vorstrafe|مسلم|مسلمة|الإسلام|اسلام|صلاتي|صلاة|صيام|صوم|نصوم|نصلي|ديانتي|مسيحي|مسيحية|يهودي|يهودية|مرض|مريض|مريضة|تشخيص|دواء|أدوية|علاج|اكتئاب|سكري|ضغط الدم|سياسة|سياسي|حزب سياسي|انتخابات|تصويت|ننتخب|نصوت|عرقية|إثنية|قبيلة|التوجه الجنسي|ميول جنسية|مثلي|مثلية|جريمة|محاكمة|سوابق|سجل جنائي)/iu;

export function isSensitiveMessinhoMemoryText(value) {
  return SENSITIVE_MEMORY_PATTERN.test(String(value ?? ''));
}
