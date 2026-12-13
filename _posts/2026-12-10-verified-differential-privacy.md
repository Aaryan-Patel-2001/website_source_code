---
title: "Formal verification of approximate differential privacy via the characteristic function"
categories:
  - research
tags:
  - differential privacy
  - type systems
  - formal verification
excerpt: "Undergraduate honors thesis (Penn State, advised by Prof. Danfeng Zhang). A language and type system that statically verifies (ε, δ)-differential privacy for programs using the Gaussian mechanism by reducing them to deterministic programs checkable with off-the-shelf verifiers such as Dafny or CPAChecker. Finalist, ACM PLDI SRC 2023."
---

**Summary:** My undergraduate honors thesis at Penn State, advised by Prof. Danfeng Zhang, presents an imperative language and type system that statically verifies *approximate* (ε, δ)-differential privacy for programs that use Gaussian noise. The type system reduces a probabilistic program to a deterministic one, so the privacy proof can be discharged by off-the-shelf verifiers such as Dafny or CPAChecker. *Finalist, ACM PLDI Student Research Competition 2023.*

## Motivation

Differential privacy (DP) implementations are notoriously easy to get wrong, and subtle errors in noise calibration or in the privacy accounting can silently void the guarantee. Language-based approaches that verify DP by construction exist, but verifying probabilistic programs directly is hard. A productive line of work reduces the problem to verifying a deterministic program. Much of that work targets pure ε-DP with Laplace noise, whereas many practical algorithms use the Gaussian mechanism and satisfy only approximate (ε, δ)-DP.

## Approach

- **Language and type system.** An imperative language for writing algorithms that use Gaussian noise, with a type system that tracks how distances between adjacent inputs propagate through the program.
- **Reduction via the characteristic function.** The type system transforms the randomized program into a deterministic program that makes the privacy cost explicit, using the characteristic function to reason about (ε, δ)-DP for Gaussian noise. Proving that the deterministic program meets its bound establishes that the original program is differentially private.
- **Off-the-shelf verification.** Because the transformed program is deterministic, standard tools can check it. I verified example algorithms with the CPAChecker model checker, and the target programs are also amenable to Dafny.
- **Soundness.** I proved the type system sound: well-typed programs whose transformed versions verify are (ε, δ)-differentially private.

## Links

- Thesis: [Penn State honors library](https://honors.libraries.psu.edu/catalog/8639ajp6493)
- Presented at the ACM PLDI 2023 Student Research Competition (finalist).
