const { prompts } = require('../config/configLoader');
const config = require('../config');

/**
 * Service for managing AI prompts
 */
class PromptService {
  constructor() {
    this.prompts = prompts.prompts;
  }

  /**
   * Get a specific prompt by name
   * @param {string} promptName - The name of the prompt
   * @returns {object} The prompt configuration
   */
  getPrompt(promptName) {
    if (!this.prompts[promptName]) {
      throw new Error(`Prompt '${promptName}' not found`);
    }
    return this.prompts[promptName];
  }

  /**
   * Format a user prompt with template variables
   * @param {string} promptName - The name of the prompt
   * @param {object} variables - Variables to replace in the template
   * @returns {string} The formatted prompt
   */
  formatUserPrompt(promptName, variables) {
    const prompt = this.getPrompt(promptName);
    let formatted = prompt.userTemplate;

    // Replace all variables in the template
    Object.keys(variables).forEach(key => {
      const regex = new RegExp(`\\{${key}\\}`, 'g');
      formatted = formatted.replace(regex, variables[key]);
    });

    return formatted;
  }

  /**
   * Get system prompt with role injection
   * @param {string} promptName - The name of the prompt
   * @param {string} styleKey - The selected interviewer style key (optional)
   * @returns {string} The system prompt with role information
   */
  getSystemPrompt(promptName, styleKey = null) {
    const prompt = this.getPrompt(promptName);
    let systemPrompt = prompt.system;
    
    // Get the selected interviewer style
    let interviewerStyle;
    if (styleKey && config.interview.interviewerStyles[styleKey]) {
      interviewerStyle = config.interview.interviewerStyles[styleKey];
    } else {
      // Use default style if not specified
      const defaultStyleKey = config.interview.defaultStyle || 'friendly';
      interviewerStyle = config.interview.interviewerStyles[defaultStyleKey];
    }
    
    // Inject interviewer role information
    systemPrompt = systemPrompt.replace(/{interviewerName}/g, interviewerStyle.name);
    systemPrompt = systemPrompt.replace(/{interviewerDescription}/g, interviewerStyle.description);
    
    // Add style-specific system prompt if available
    if (interviewerStyle.systemPrompt) {
      systemPrompt = interviewerStyle.systemPrompt + '\n\n' + systemPrompt;
    }
    
    return systemPrompt;
  }

  /**
   * Build messages array for AI API
   * @param {string} promptName - The name of the prompt
   * @param {object} variables - Variables for the user template
   * @param {string} styleKey - The selected interviewer style key (optional)
   * @returns {array} Messages array for AI API
   */
  buildMessages(promptName, variables, styleKey = null) {
    const prompt = this.getPrompt(promptName);
    const messages = [
      {
        role: 'system',
        content: this.getSystemPrompt(promptName, styleKey)
      },
      {
        role: 'user',
        content: this.formatUserPrompt(promptName, variables)
      }
    ];

    // Add additional instructions if they exist
    if (prompt.evaluationPrinciples) {
      messages[0].content += '\n\n评分原则：\n' + prompt.evaluationPrinciples.map((p, i) => `${i + 1}. ${p}`).join('\n');
    }

    if (prompt.guidanceRequirements) {
      messages[0].content += '\n\n引导要求：\n' + prompt.guidanceRequirements.map((p, i) => `${i + 1}. ${p}`).join('\n');
    }

    return messages;
  }

  /**
   * Get all available prompt names
   * @returns {array} Array of prompt names
   */
  getAvailablePrompts() {
    return Object.keys(this.prompts);
  }

  /**
   * Get prompt usage information
   * @returns {object} Usage information for all prompts
   */
  getPromptUsage() {
    return prompts._usage;
  }
}

module.exports = new PromptService();