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

## Research
I am broadly interested in security and privacy, programming languages, and program analysis. A lot of my work uses programming languages and program analysis techniques to check human-facing security and privacy claims regarding software artifacts and the actual program behavior. I am currently working on two projects. 

My first project is about using static analysis and large language models to establish consistency between commit messages and code changes for open source software like [gem5](https://github.com/gem5/gem5) maintained on GitHub. Just getting started, but I previously worked on this as a part of course project in _CS 782 - Advanced Security and Privacy_ where I used call graph analysis and different prompting techniques, made some benchmark datasets, and got baseline results using commits in machine learning library [pytorch](https://github.com/pytorch/pytorch). 

My second project is about checking privacy nutrition labels aganist source code using information flow type system. Privacy nutrition labels are representations of privacy policies (data collection, sharing, and handling practices) which summarizes the policies in a way it is easier for end-users to interpret, just like nutrition labels on food items. Google adopted privacy nutriton labels on Play Store and shows end-user an app's data handling practices before they install it. Currently, an Android developer wanting to publish their app on play store needs to provide accurate description of how their app handles user data. Current work allows Android developers to add annotations into their java source code stating what they think their code is doing with user data, and the tool extracts out a high-level privacy label appropriate for the Play Store. Think of this as if adding specifications on method signatures regarding what data is being accessed and transmitted off user device. We aim to show that code satisfies these specifications and is handling user data exactly how the developer expects. Our goal is to end up with a tool that can guarantee highly accurate privacy nutrition labels and can be used by any Android developer. To do this, we are doing information flow tracking statically using a security type system. We have defined privacy labels into a lattice structure (a partially ordered set where every two elements have a supremum and an infimum). The security type system assigns privacy labels to each value and uses type checking to ensure at compile time that data never flows from a high context to low context, defined formally via the partial order on privacy labels. This ensures that the privacy labels on Play Store reflects the behaviour in the source code of the applications. 

During undergrad, I worked on developing a language and novel type system for automatically enforcing approximate differentially privacy for programs that use Gaussian noise. The type system is sound and transforms a probabilistic differentially private program into a deterministic one which makes the privacy costs explicit using the characteristic function of privacy loss random variable. This deterministic program can be verified using an existing off the shelf verifier, like Dafny or CPAChecker. I have also done an independent study with Prof. Loris D’Antoni studying capabilities of large language models for program synthesis. I explored grammar-constrained decoding, a technique to generate output constrained by context-free grammar. 


## Service 

QGrads, Grad Student Org at UW-Madison, President<br>
Artifact Evaluation Committee, PETS 2026<br>
Artifact Evaluation Committee, IEEE S&P 2026<br>
Poster Committee, IEEE S&P 2025<br>
Student volunteer, ACM PLDI 2023 


## Personal

Outside of work, I like weightlifting, running, swimming, and playing tennis. 

## News

_May 2026_: I finished all the M.S. CS coursework requirements

_April 2026_: 
  1. I passed my PhD Qualifying exam 
  2. 'Analyzing gem5 commit-code inconsistency with LLMs' accepted for presentation at gem5 workshop (ISCA '26) 

_January 2025_: I started an independent study with Prof. Ethan Checcheti 

_November 2024_: I attended [Midwest Security Workshop](https://www.midwestsecurityworkshop.com/) 

_June 2024_: I attended [Oregon Programming Languages Summer School](https://www.cs.uoregon.edu/research/summerschool/summer24/)

<!-- _September 2023_: Started Ph.D. at UW Madison Computer Sciences

_June 2023_: I attended my first academic conference - Programming language Design and Implementation -->
