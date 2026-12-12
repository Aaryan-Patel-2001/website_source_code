---
permalink: /
title: "About me"
excerpt: "About me"
author_profile: true
redirect_from:
  - /about/
  - /about.html
---

Hello! I’m Aaryan (Pronouns: He/Him), a Computer Science Ph.D. student at the School of [Computer, Information, and Data Sciences](https://cdis.wisc.edu/) in the [madS&P](https://madsp.cs.wisc.edu/) and [madPL](https://madpl.cs.wisc.edu/) groups at The University of Wisconsin-Madison where I am fortunate to be advised by [Prof. Ethan Cecchetti](https://cecchetti.sites.cs.wisc.edu/). I did my bachelor's at Penn State University in Computer science with honors in computer science, where I was advised by Prof. Danfeng Zhang.

**I am looking for Summer 2027 Research or R&D Engineering internships** in security, privacy, PL/program analysis, or LLM4Code. Here is my [resume]({{ site.baseurl }}/files/resume.pdf); feel free to reach out!
{: .notice--info}

## Research
I work at the intersection of security & privacy, programming languages, and program analysis. My research uses these techniques to check human-facing security and privacy claims, such as commit messages and privacy labels, against what the code actually does.

### Current projects

**Vulcan: agentic LLM review of code changes.** Commit messages that misrepresent their changes can hide bugs and security regressions. Vulcan is an agentic LLM pull-request reviewer that flags such commits as well as newly introduced vulnerabilities. It substantially outperforms naive prompting on a benchmark of commits from the [gem5](https://github.com/gem5/gem5) architecture simulator, and its GitHub Actions workflow is under review for adoption by gem5.

**FDAVerif: verifying Android privacy labels.** Play Store "data safety" (DSS) labels are self-reported by developers. FDAVerif is a security type system that attaches to the Java compiler that treats these labels as information flow policies and checks them against an app's source code at compile time. We represented Play Store DSS labels in a mathematical structure required for using static type-based information flow control without losing their underlying meaning. We ran our tool on real open-source Android apps. 

### Past work
- **Verified differential privacy** (honors thesis, Penn State, with Prof. Danfeng Zhang): a language and type system that statically verifies approximate differential privacy for programs using Gaussian noise, reducing them to deterministic programs checkable by off-the-shelf verifiers like Dafny or CPAChecker. _Finalist, ACM PLDI Student Research Competition 2023._
- **LLMs for program synthesis** (independent study with Prof. Loris D'Antoni): explored grammar-constrained decoding, which constrains LLM output to a context-free grammar.

## Service 

QGrads, Grad Student Org at UW-Madison, President<br>
Artifact Evaluation Committee, PETS 2026, 2027<br>
Artifact Evaluation Committee, IEEE S&P 2026<br>
Poster Committee, IEEE S&P 2025<br>
Student volunteer, ACM PLDI 2023 


## Personal

Outside of work, I like weightlifting, running, and swimming. 

## News

_October 2026_: Presented a poster at Midwest Security Workshop 

_May 2026_: I finished all the M.S. CS coursework requirements

_April 2026_: 
  1. I passed my PhD Qualifying exam 
  2. 'Analyzing gem5 commit-code inconsistency with LLMs' accepted for presentation at gem5 workshop (ISCA '26) 

_January 2025_: I started an independent study with Prof. Ethan Cecchetti 

_November 2024_: I attended [Midwest Security Workshop](https://www.midwestsecurityworkshop.com/) 

_June 2024_: I attended [Oregon Programming Languages Summer School](https://www.cs.uoregon.edu/research/summerschool/summer24/)

<!-- _September 2023_: Started Ph.D. at UW Madison Computer Sciences

_June 2023_: I attended my first academic conference - Programming language Design and Implementation -->
