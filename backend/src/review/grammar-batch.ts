import * as fs from 'fs';
import * as path from 'path';
import { resolveDataDir } from '../importer/data-paths';
import { PARADIGMS_FILE, buildParadigmsWorkbook, PARADIGMS } from './paradigms';

/**
 * Writes grammar batch 2 (the paradigms) into the data folder, in the
 * elicitation format. It used to be a side effect of `npm run doubts`; since
 * Dec 2, 2026 the private data repo folds those sentences into a single
 * validation workbook, so the loose file is only written on request and never
 * overwritten (it may already be filled in).
 *
 * Usage: npm run grammar-batch [-- --force]
 */
export async function writeGrammarBatch(dataDir: string, force = false): Promise<string> {
  const target = path.join(dataDir, PARADIGMS_FILE);
  if (fs.existsSync(target) && !force) {
    console.log(`Grammar batch: already exists and is left untouched (${target})`);
    return target;
  }
  await buildParadigmsWorkbook().xlsx.writeFile(target);
  console.log(`Grammar batch: ${PARADIGMS.length} sentences in ${target}`);
  return target;
}

// Only runs as a CLI; importing it from a test executes nothing.
if (require.main === module) {
  writeGrammarBatch(resolveDataDir(), process.argv.includes('--force')).catch((e) => {
    console.error(e);
    process.exit(1);
  });
}
