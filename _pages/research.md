---
layout: archive
title: "Research"
permalink: /research/
author_profile: true
---

{% include base_path %}

My research applies techniques from **programming languages** and **program analysis** to **security & privacy**. The theme is checking human-facing security and privacy claims, such as commit messages, app privacy labels, and differential privacy guarantees, against what the code actually does. Current work combines static enforcement (security type systems, information flow control) with LLM-based analysis of code changes.

I'm a Ph.D. student at UW-Madison in the [madS&P](https://madsp.cs.wisc.edu/) and [madPL](https://madpl.cs.wisc.edu/) groups, advised by [Prof. Ethan Cecchetti](https://cecchetti.sites.cs.wisc.edu/). See also my [publications]({{ site.baseurl }}/publications/) and [Google Scholar]({{ site.author.googlescholar }}).

## Projects

{% assign research_posts = site.categories.research | sort: "date" | reverse %}
{% for post in research_posts %}
  {% include archive-single.html %}
{% endfor %}

### Other work

**LLMs for program synthesis** (independent study with Prof. Loris D'Antoni): explored grammar-constrained decoding (GCD), which restricts an LLM's token-level output to strings in a given context-free grammar.
