import { compareCode } from "../runners/code"
import type { ComparisonResult } from "../types"

const TS_FIB = `
function fib(n) {
  if (n <= 1) return n
  return fib(n - 1) + fib(n - 2)
}
fib(30)
`

const PY_FIB = `
def fib(n):
    if n <= 1:
        return n
    return fib(n - 1) + fib(n - 2)
fib(30)
`

const TS_PRIME_SIEVE = `
function sieve(n) {
  const primes = new Array(n + 1).fill(true)
  primes[0] = primes[1] = false
  for (let i = 2; i * i <= n; i++) {
    if (primes[i]) {
      for (let j = i * i; j <= n; j += i) {
        primes[j] = false
      }
    }
  }
  return primes.filter(Boolean).length
}
sieve(100000)
`

const PY_PRIME_SIEVE = `
def sieve(n):
    primes = [True] * (n + 1)
    primes[0] = primes[1] = False
    i = 2
    while i * i <= n:
        if primes[i]:
            for j in range(i * i, n + 1, i):
                primes[j] = False
        i += 1
    return sum(primes)
sieve(100000)
`

const TS_MATRIX = `
function matmul(a, b) {
  const n = a.length
  const result = Array.from({ length: n }, () => new Array(n).fill(0))
  for (let i = 0; i < n; i++) {
    for (let j = 0; j < n; j++) {
      for (let k = 0; k < n; k++) {
        result[i][j] += a[i][k] * b[k][j]
      }
    }
  }
  return result
}
const n = 100
const a = Array.from({ length: n }, () => Array.from({ length: n }, () => Math.random()))
const b = Array.from({ length: n }, () => Array.from({ length: n }, () => Math.random()))
matmul(a, b)
`

const PY_MATRIX = `
import random
def matmul(a, b):
    n = len(a)
    result = [[0] * n for _ in range(n)]
    for i in range(n):
        for j in range(n):
            for k in range(n):
                result[i][j] += a[i][k] * b[k][j]
    return result
n = 100
a = [[random.random() for _ in range(n)] for _ in range(n)]
b = [[random.random() for _ in range(n)] for _ in range(n)]
matmul(a, b)
`

const TS_STRING_OPS = `
let s = ""
for (let i = 0; i < 50000; i++) {
  s += "a"
}
s.split("").reverse().join("")
s.toUpperCase()
s.replace(/a/g, "b")
`

const PY_STRING_OPS = `
s = ""
for i in range(50000):
    s += "a"
s[::-1]
s.upper()
s.replace("a", "b")
`

export async function runComputeBenchmarks(): Promise<ComparisonResult[]> {
  const results: ComparisonResult[] = []

  const fib = await compareCode("Fibonacci(30)", TS_FIB, PY_FIB, 20)
  results.push({
    benchmark: "Fibonacci(30)",
    tsResult: fib.ts,
    pyResult: fib.py,
    winner: fib.ts.avgMs < fib.py.avgMs ? "ts" : "py",
    speedupFactor: fib.py.avgMs / fib.ts.avgMs,
  })

  const sieve = await compareCode("Prime Sieve (100K)", TS_PRIME_SIEVE, PY_PRIME_SIEVE, 20)
  results.push({
    benchmark: "Prime Sieve (100K)",
    tsResult: sieve.ts,
    pyResult: sieve.py,
    winner: sieve.ts.avgMs < sieve.py.avgMs ? "ts" : "py",
    speedupFactor: sieve.py.avgMs / sieve.ts.avgMs,
  })

  const matrix = await compareCode("Matrix Mult (100x100)", TS_MATRIX, PY_MATRIX, 10)
  results.push({
    benchmark: "Matrix Mult (100x100)",
    tsResult: matrix.ts,
    pyResult: matrix.py,
    winner: matrix.ts.avgMs < matrix.py.avgMs ? "ts" : "py",
    speedupFactor: matrix.py.avgMs / matrix.ts.avgMs,
  })

  const str = await compareCode("String Ops (50K)", TS_STRING_OPS, PY_STRING_OPS, 15)
  results.push({
    benchmark: "String Ops (50K)",
    tsResult: str.ts,
    pyResult: str.py,
    winner: str.ts.avgMs < str.py.avgMs ? "ts" : "py",
    speedupFactor: str.py.avgMs / str.ts.avgMs,
  })

  return results
}

