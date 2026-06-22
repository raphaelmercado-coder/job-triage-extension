/**
 * @typedef {Object} Profile
 * @property {string[]} skills
 * @property {string[]} tools
 * @property {string[]} certifications  // standards/frameworks/certs (e.g. SOC 2)
 * @property {string[]} industries      // verticals/domains (e.g. fintech)
 * @property {string[]} roles           // titles held / target roles
 * @property {string} seniority         // entry|junior|mid|senior|lead|manager|director|executive
 * @property {number|null} years
 * @property {string} [resume]          // full resume text, primary LLM signal
 */

/**
 * @typedef {Object} Job
 * @property {string} text     // full job description, plain text
 * @property {string} url
 * @property {string} company  // best-effort, user-editable
 * @property {string} role     // best-effort, user-editable
 */

/**
 * @typedef {Object} Verdict
 * @property {'APPLY'|'MAYBE'|'SKIP'} verdict
 * @property {number} score          // 0..1
 * @property {string[]} matched      // requirements the user covers
 * @property {string[]} gaps         // requirements the user lacks
 * @property {string[]} reasons      // human-readable lines
 * @property {string[]} gate         // scam signals found (set by router, not judge)
 * @property {'keyword'|'llm'} source
 */

/**
 * Every judge implements this.
 * @callback JudgeFn
 * @param {Profile} profile
 * @param {Job} job
 * @param {Object} [opts]
 * @returns {Promise<Verdict>}
 */
export {};
