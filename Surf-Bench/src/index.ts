import { program } from "commander"
import chalk from "chalk"
import { runJsonBenchmarks } from "./suites/json"
import { runComputeBenchmarks } from "./suites/compute"
import { runHttpBenchmarks } from "./suites/http"
import { runStartupBenchmarks } from "./suites/startup"
import { displayComparison, printHeader } from "./utils/display"
import type { ComparisonResult } from "./types"

program
  .name("surf-bench")
  .description("Benchmark suite for comparing TypeScript and Python implementations")
  .version("1.0.0")

program
  .option("-t, --target <target>", "Target runtime (ts, py, both)", "both")
  .option("-s, --suite <suite>", "Benchmark suite (json, compute, http, startup, all)", "all")
  .option("-c, --compare", "Run comparison benchmarks")
  .option("-a, --all", "Run all benchmarks")
  .option("-k, --api-key <key>", "API key for HTTP benchmarks")
  .option("-i, --iterations <n>", "Number of iterations", "100")

program.parse()

const opts = program.opts()

async function main() {
  console.log(chalk.bold.magenta(`
  ╔═══════════════════════════════════════════════════╗
  ║                                                   ║
  ║   🏄  S U R F - B E N C H                         ║
  ║                                                   ║
  ║   TypeScript vs Python Performance Comparison     ║
  ║                                                   ║
  ╚═══════════════════════════════════════════════════╝
  `))

  const allResults: ComparisonResult[] = []
  const suite = opts.suite || "all"

  if (suite === "json" || suite === "all") {
    printHeader("JSON Operations")
    const jsonResults = await runJsonBenchmarks()
    allResults.push(...jsonResults)
    displayComparison(jsonResults)
  }

  if (suite === "compute" || suite === "all") {
    printHeader("Compute Operations")
    const computeResults = await runComputeBenchmarks()
    allResults.push(...computeResults)
    displayComparison(computeResults)
  }

  if (suite === "startup" || suite === "all") {
    printHeader("Server Startup")
    try {
      const startupResults = await runStartupBenchmarks()
      allResults.push(...startupResults)
      displayComparison(startupResults)
    } catch (e) {
      console.log(chalk.yellow("  Skipping startup benchmarks (servers not available)"))
    }
  }

  if (suite === "http" || suite === "all") {
    printHeader("HTTP API Benchmarks")
    const apiKey = opts.apiKey || process.env.ADMIN_API_KEY || ""
    if (!apiKey) {
      console.log(chalk.yellow("  Skipping HTTP benchmarks (no API key provided)"))
      console.log(chalk.gray("  Use --api-key <key> or set ADMIN_API_KEY env var"))
    } else {
      try {
        const httpResults = await runHttpBenchmarks(apiKey)
        allResults.push(...httpResults)
        displayComparison(httpResults)
      } catch (e) {
        console.log(chalk.yellow("  Skipping HTTP benchmarks (servers not running)"))
      }
    }
  }

  if (allResults.length > 0) {
    printHeader("Final Summary")

    const tsWins = allResults.filter((r) => r.winner === "ts").length
    const pyWins = allResults.filter((r) => r.winner === "py").length
    const avgSpeedup = allResults.reduce((a, b) => a + b.speedupFactor, 0) / allResults.length

    console.log(chalk.bold(`  Total Benchmarks: ${allResults.length}`))
    console.log(chalk.blue(`  TypeScript Wins:  ${tsWins}`))
    console.log(chalk.yellow(`  Python Wins:      ${pyWins}`))
    console.log(chalk.magenta(`  Avg TS Speedup:   ${avgSpeedup.toFixed(2)}x`))
    console.log()

    if (tsWins > pyWins) {
      console.log(chalk.green.bold("  🏆 TypeScript (Bun) is the overall winner!"))
    } else if (pyWins > tsWins) {
      console.log(chalk.yellow.bold("  🏆 Python is the overall winner!"))
    } else {
      console.log(chalk.gray.bold("  🤝 It's a tie!"))
    }
  }

  console.log()
}

main().catch(console.error)

