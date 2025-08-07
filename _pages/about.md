---
permalink: /
title: "About me"
excerpt: "About me"
author_profile: true
redirect_from:
  - /about/
  - /about.html
---

Hello! I’m Aaryan (Pronouns: He/Him), a Computer Science Ph.D. student at the School of [Computer, Information, and Data Sciences](https://cdis.wisc.edu/) in the [madS&P](https://madsp.cs.wisc.edu/) and [madPL](https://madpl.cs.wisc.edu/) groups at The University of Wisconsin-Madison working with Prof. Ethan Cecchetti. I am broadly interested in privacy and programming languages. I did my bachelor's at Penn State University in Computer science with honors in computer science, where I was advised by Prof. Danfeng Zhang.

## Research
I am broadly interested in security and privacy, programming languages, and program analysis.  

 My current project is about enforcing privacy nutrition labels in Android platform for Java source code. Privacy nutrition labels are representations of privacy policies (data collection, sharing, and handling practices) which summarizes the policies in a way it is easier for end-users to interpret, just like nutrition labels on food items. Current work allows Android developers to add annotations into their code (i.e specifications of what they think their code does with user data) and extract out a high-level privacy nutrition label appropriate for Google play store. We want to show that the code satisfies those specifications and is handling the data exactly how the developer expects. 

To do this, we are doing information flow tracking statically using a security type system. We have defined privacy nutrition labels into a structure with certain properties, and using those properties in an additional type checking phase that we add to Java compiler. Our goal is to end up with a tool that is usable, and can statically guarantee absence of undesired flows of information for sensitive end-user data thus generating highly accurate privacy nutrition labels for Google's data safety section.   

During undergrad, I worked on developing a language and novel type system for automatically enforcing approximate differentially privacy for programs that use Gaussian noise. The type system is sound and transforms a probabilistic differentially private program into a deterministic one which makes the privacy costs explicit using the characteristic function of privacy loss random variable. This deterministic program can be verified using an existing off the shelf verifier, like Dafny or CPAChecker. 

Another interesting project I worked on was the final project for _CS 782 - Advanced Security and Privacy_ (Taught by Prof. Kaseem Fawaz) where I used Large language models and static call graph analysis for checking consistency between commit messages and code changes on GitHub. I have also done an independent study with Prof. Loris D’Antoni studying capabilities of large language models for program synthesis. I explored grammar-constrained decoding, a technique to generate output constrained by context-free grammar. 

## Personal

Outside of work, I like weightlifting, running, swimming, and playing tennis. 

## News

_January 2025_: I started an independent study with Prof. Ethan Checcheti 

_November 2024_: I attended [Midwest Security Workshop](https://www.midwestsecurityworkshop.com/) 

_June 2024_: I attended [Oregon Programming Languages Summer School](https://www.cs.uoregon.edu/research/summerschool/summer24/)

_September 2023_: Started Ph.D. at UW Madison Computer Sciences

_June 2023_: I attended my first academic conference - Programming language Design and Implementation
