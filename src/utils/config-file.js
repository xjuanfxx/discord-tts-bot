const fs = require('fs');
const path = require('path');
const logger = require('@greencoast/logger');

const CONFIG_PATH = path.join(__dirname, '../../config/settings.json');

/**
 * Gets the line and column of the character at the given index.
 */
const getLineAndColumn = (text, index) => {
  const before = text.slice(0, index);
  const lines = before.split('\n');
  return { line: lines.length, column: lines[lines.length - 1].length + 1 };
};

/**
 * Finds where a JSON text stops being valid, without relying on the parser error message
 * (which includes a piece of the file, e.g. a token or an API key).
 */
const findErrorIndex = (text) => {
  let low = 0;
  let high = text.length;

  // The longest prefix that can still be completed into valid JSON tells where the error is.
  // A prefix is "valid so far" if the parser fails only because the text ended.
  const isValidSoFar = (prefix) => {
    try {
      JSON.parse(prefix);
      return true;
    } catch (error) {
      return /end of JSON input|Unterminated string/i.test(error.message);
    }
  };

  while (low < high) {
    const middle = Math.ceil((low + high) / 2);
    if (isValidSoFar(text.slice(0, middle))) {
      low = middle;
    } else {
      high = middle - 1;
    }
  }

  return low;
};

/**
 * Checks that config/settings.json (if it exists) is valid JSON before the config is loaded.
 * If it isn't, it logs where the error is WITHOUT printing the contents of the file (it contains
 * the bot token and API keys) and exits.
 */
const validateConfigFile = () => {
  if (!fs.existsSync(CONFIG_PATH)) {
    return;
  }

  const text = fs.readFileSync(CONFIG_PATH, 'utf8');
  try {
    JSON.parse(text);
  } catch (error) {
    const { line, column } = getLineAndColumn(text, findErrorIndex(text));
    logger.fatal(`config/settings.json is not valid JSON (around line ${line}, column ${column}). Check that every text value is wrapped in double quotes ("like this") and that there are commas between the settings but not after the last one.`);
    process.exit(1);
  }
};

const EXAMPLE_PATH = path.join(__dirname, '../../config/settings.json.example');

/**
 * Adds to config/settings.json the settings of settings.json.example that it doesn't have yet (new options
 * added in an update), with their default value. It never changes nor removes the settings that are already
 * there. If settings.json doesn't exist, it's created from the example (unless the bot is configured with
 * environment variables), and the bot stops so the token can be filled in.
 * Call it after validateConfigFile().
 * @returns {string[]} The settings that were added.
 */
const syncConfigFile = () => {
  if (!fs.existsSync(EXAMPLE_PATH)) {
    return [];
  }

  const example = JSON.parse(fs.readFileSync(EXAMPLE_PATH, 'utf8'));

  if (!fs.existsSync(CONFIG_PATH)) {
    if (process.env.DISCORD_TOKEN) {
      // Configured with environment variables, there's no need for a settings.json.
      return [];
    }

    try {
      fs.writeFileSync(CONFIG_PATH, `${JSON.stringify(example, null, 2)}\n`);
    } catch (error) {
      logger.fatal(`There is no config/settings.json and it could not be created: ${error.message}`);
      process.exit(1);
    }

    logger.fatal('Created config/settings.json from settings.json.example. Fill in your bot token (and the other settings you want) and start the bot again.');
    process.exit(1);
  }

  const current = JSON.parse(fs.readFileSync(CONFIG_PATH, 'utf8'));
  const missing = Object.keys(example).filter((key) => !(key in current));

  if (missing.length < 1) {
    return [];
  }

  // Keep the order of the example, and any setting that isn't in the example at the end.
  const merged = {};
  Object.keys(example).forEach((key) => {
    merged[key] = key in current ? current[key] : example[key];
  });
  Object.keys(current).forEach((key) => {
    if (!(key in merged)) {
      merged[key] = current[key];
    }
  });

  try {
    fs.copyFileSync(CONFIG_PATH, `${CONFIG_PATH}.backup`);
    fs.writeFileSync(CONFIG_PATH, `${JSON.stringify(merged, null, 2)}\n`);
  } catch (error) {
    // e.g. a read-only Docker volume. Not fatal, the missing settings just use their default value.
    logger.warn(`Could not add the new settings (${missing.join(', ')}) to config/settings.json: ${error.message}`);
    return [];
  }

  logger.info(`Added the new settings ${missing.join(', ')} to config/settings.json with their default values (backup saved as settings.json.backup).`);
  return missing;
};

const EMPTY_VALUES = ['', 'null', 'undefined'];

/**
 * Makes config.get() return null for text values that mean "nothing", like "" or "null" (it's easy to write
 * "testing_guild_id": "null" instead of null). Otherwise they'd be used as real values, e.g. a guild ID "null".
 * @param {ConfigProvider} config
 */
const treatEmptyValuesAsNull = (config) => {
  const get = config.get.bind(config);

  config.get = (key) => {
    const value = get(key);
    return typeof value === 'string' && EMPTY_VALUES.includes(value.trim().toLowerCase()) ? null : value;
  };
};

module.exports = {
  validateConfigFile,
  syncConfigFile,
  treatEmptyValuesAsNull
};
