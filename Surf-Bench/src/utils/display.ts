import Table from "cli-table3"
import chalk from "chalk"
import type { BenchmarkResult, ComparisonResult } from "../types"
import { formatMs, formatOps } from "./stats"

export function displayResult(result: BenchmarkResult): void {
  const table = new Table({
    head: [chalk.cyan("Metric"), chalk.cyan("Value")],
    colWidths: [20, 25],
  })

  table.push(
    ["Name", chalk.bold(result.name)],
    ["Target", result.target.toUpperCase()],
    ["Iterations", result.iterations.toLocaleString()],
    ["Total Time", formatMs(result.totalMs)],
    ["Avg", chalk.green(formatMs(result.avgMs))],
    ["Min", formatMs(result.minMs)],
    ["Max", formatMs(result.maxMs)],
    ["P50", formatMs(result.p50Ms)],
    ["P95", chalk.yellow(formatMs(result.p95Ms))],
    ["P99", chalk.red(formatMs(result.p99Ms))],
    ["Throughput", chalk.magenta(formatOps(result.opsPerSec))]
  )

  if (result.memoryMb !== undefined) {
    table.push(["Memory Delta", `${result.memoryMb.toFixed(2)} MB`])
  }

  console.log(table.toString())
}

export function displayComparison(results: ComparisonResult[]): void {
  const table = new Table({
    head: [
      chalk.cyan("Benchmark"),
      chalk.blue("TS (avg)"),
      chalk.yellow("PY (avg)"),
      chalk.green("Winner"),
      chalk.magenta("Speedup"),
    ],
    colWidths: [25, 15, 15, 10, 12],
  })

  for (const r of results) {
    const tsAvg = r.tsResult ? formatMs(r.tsResult.avgMs) : "N/A"
    const pyAvg = r.pyResult ? formatMs(r.pyResult.avgMs) : "N/A"
    const winner =
      r.winner === "ts"
        ? chalk.blue("TS")
        : r.winner === "py"
          ? chalk.yellow("PY")
          : chalk.gray("TIE")
    const speedup =
      r.speedupFactor > 1
        ? chalk.green(`${r.speedupFactor.toFixed(2)}x`)
        : chalk.red(`${r.speedupFactor.toFixed(2)}x`)

    table.push([r.benchmark, tsAvg, pyAvg, winner, speedup])
  }

  console.log("\n" + chalk.bold.underline("Comparison Results") + "\n")
  console.log(table.toString())
}

export function displaySummary(results: BenchmarkResult[]): void {
  console.log("\n" + chalk.bold.underline("Benchmark Summary") + "\n")

  const table = new Table({
    head: [
      chalk.cyan("Name"),
      chalk.cyan("Avg"),
      chalk.cyan("P95"),
      chalk.cyan("Ops/s"),
    ],
    colWidths: [30, 15, 15, 18],
  })

  for (const r of results) {
    table.push([
      r.name,
      formatMs(r.avgMs),
      formatMs(r.p95Ms),
      formatOps(r.opsPerSec),
    ])
  }

  console.log(table.toString())
}

export function printHeader(text: string): void {
  console.log("\n" + chalk.bold.blue("═".repeat(50)))
  console.log(chalk.bold.blue(`  ${text}`))
  console.log(chalk.bold.blue("═".repeat(50)) + "\n")
}

export function printProgress(current: number, total: number, name: string): void {
  const pct = ((current / total) * 100).toFixed(0)
  process.stdout.write(`\r${chalk.gray(`[${pct}%]`)} Running: ${chalk.cyan(name)}...`)
}

