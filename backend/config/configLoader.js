const fs = require('fs');
const path = require('path');
const yaml = require('js-yaml');

// Load environment variables
require('dotenv').config();

// Load YAML configuration
function loadYamlConfig() {
  const configPath = path.join(__dirname, '..', 'config.yaml');
  try {
    const fileContents = fs.readFileSync(configPath, 'utf8');
    let config = yaml.load(fileContents);
    
    // Replace environment variables
    config = replaceEnvVars(config);
    
    // Apply environment-specific overrides
    if (process.env.NODE_ENV === 'development' && config.development) {
      config = deepMerge(config, config.development);
      delete config.development;
    }
    
    return config;
  } catch (error) {
    console.error('Error loading config.yaml:', error);
    process.exit(1);
  }
}

// Load prompts configuration
function loadPrompts() {
  const promptsPath = path.join(__dirname, '..', 'prompts.json');
  try {
    const fileContents = fs.readFileSync(promptsPath, 'utf8');
    return JSON.parse(fileContents);
  } catch (error) {
    console.error('Error loading prompts.json:', error);
    process.exit(1);
  }
}

// Replace ${VAR_NAME} with environment variables
function replaceEnvVars(obj) {
  if (typeof obj === 'string') {
    const matches = obj.match(/\$\{([^}]+)\}/g);
    if (matches) {
      matches.forEach(match => {
        const varName = match.slice(2, -1);
        const value = process.env[varName];
        if (value !== undefined) {
          obj = obj.replace(match, value);
        }
      });
    }
    return obj;
  } else if (Array.isArray(obj)) {
    return obj.map(item => replaceEnvVars(item));
  } else if (obj !== null && typeof obj === 'object') {
    const result = {};
    for (const key in obj) {
      result[key] = replaceEnvVars(obj[key]);
    }
    return result;
  }
  return obj;
}

// Deep merge objects
function deepMerge(target, source) {
  const output = { ...target };
  if (isObject(target) && isObject(source)) {
    Object.keys(source).forEach(key => {
      if (isObject(source[key])) {
        if (!(key in target)) {
          output[key] = source[key];
        } else {
          output[key] = deepMerge(target[key], source[key]);
        }
      } else {
        output[key] = source[key];
      }
    });
  }
  return output;
}

function isObject(item) {
  return item && typeof item === 'object' && !Array.isArray(item);
}

// Export configurations
const config = loadYamlConfig();
const prompts = loadPrompts();

module.exports = {
  config,
  prompts
};