# toughcrowd

A panel of six reviewers that judges an idea from six different seats, a conductor that names the disagreement that decides it, and a ledger that records what the panel said and what happened afterwards.

It is packaged as one [Agent Skill](https://agentskills.io), so any agent that reads `SKILL.md` can run it. Nothing else here is tied to a technology: the agent files are plain markdown, the reviewer return is a JSON Schema, and the ledger is one markdown file per idea.

![How toughcrowd works. Your pitch goes word for word to a conductor, which starts six blind reviewers as separate subagents. Each returns a score, its case and what would flip it. The conductor names the crux, the cheapest test and a verdict, and every run is logged in a ledger.](docs/toughcrowd-how-it-works.png)

## Install

The skill is one folder, `skills/toughcrowd/`. Installing it means putting that folder where your agent looks for skills.

### With an installer

Each of these fetches the folder from this repo and puts it in place:

```bash
# skills CLI: asks which of your agents to install to. Add -g to install for all your projects.
npx skills add nlauchande/toughcrowd

# GitHub CLI 2.90 or later. Swap claude-code for codex, cursor, gemini-cli or github-copilot.
gh skill install nlauchande/toughcrowd toughcrowd --agent claude-code --scope user

# Gemini CLI
gemini skills install https://github.com/nlauchande/toughcrowd.git --path skills/toughcrowd
```

### By hand

```bash
git clone https://github.com/nlauchande/toughcrowd
mkdir -p ~/.claude/skills ~/.agents/skills
cp -r toughcrowd/skills/toughcrowd ~/.claude/skills/    # Claude Code
cp -r toughcrowd/skills/toughcrowd ~/.agents/skills/    # Codex, Cursor, Copilot CLI, Gemini CLI
```

Those two folders cover five agents. The full list, for a personal install or for one shared through a repo:

| Agent | Personal folder | Project folder |
| --- | --- | --- |
| Claude Code | `~/.claude/skills/` | `.claude/skills/` |
| Codex | `~/.agents/skills/` | `.agents/skills/` |
| Cursor | `~/.agents/skills/` or `~/.cursor/skills/` | `.agents/skills/` or `.cursor/skills/` |
| GitHub Copilot CLI | `~/.agents/skills/` or `~/.copilot/skills/` | `.agents/skills/` or `.github/skills/` |
| Gemini CLI | `~/.agents/skills/` or `~/.gemini/skills/` | `.agents/skills/` or `.gemini/skills/` |
| Hermes | `~/.hermes/skills/` | |

Claude Code and Codex also follow a symlink, so you can link the folder instead of copying it and update it with `git pull`.

### Claude apps

Zip the folder so that `toughcrowd/` itself is at the top of the zip, then upload the zip as a skill:

```bash
cd toughcrowd/skills && zip -r toughcrowd.zip toughcrowd
```

Anthropic's guide has the upload steps: [Use skills in Claude](https://support.claude.com/en/articles/12512180).

### Tested so far

Only the by-hand route into `~/.claude/skills/` has been run so far. The installer commands follow each tool's own documentation and have not yet been run against this repo. If one fails, please open an issue.

## Use it

1. Install the skill, as above.
2. Pitch an idea and ask for the tough crowd: "Run the tough crowd on this: ...".
3. Later, tell the agent how it turned out. It updates the record in `ledger/`.

The agent needs to be able to start subagents. Without them the reviewers cannot be blind, and the skill stops and says so.

## Layout

```
skills/toughcrowd/
  SKILL.md                         the conductor: triage, dispatch, verdict, ledger
  LICENSE.txt                      the licence, kept here so it travels with every install
  agents/                          one file per reviewer, read only by its subagent
    naysayer.md                    why did it fail?
    first-principles-thinker.md    what must be true?
    irrational-optimist.md         what if it goes ten times better?
    pragmatist.md                  what is the smallest real test?
    reckless.md                    what ships in 48 hours?
    second-order-thinker.md        and then what?
  references/
    ledger.md                      record format and follow-up rules
  assets/
    review.schema.json             what every reviewer returns
    ledger-template.md             a blank record
ledger/                            one record per idea
tests/smoke/                       a made-up pitch and the checks a good run passes
evals/                             test cases for the conductor's rules, kept outside the skill
docs/                              the website (published with GitHub Pages) and the diagram
```

The `agents/` folder follows the layout Anthropic uses in its own skills: a file of instructions for each subagent the skill starts.

## How a run works

1. A pitch arrives. The conductor triages it.
2. If the person wrote the pitch, it is used word for word. If it came as speech or scattered notes, the conductor writes it in the person's words, adds nothing of its own, and shows it to the person before the panel starts.
3. The conductor starts six subagents in one batch. Each gets the pitch word for word and the path to its own agent file, and nothing else but any limits the runner sets on every subagent.
4. Each reviewer returns a score, a case and a "flips if" fact. The SecondOrderThinker also returns dated predictions.
5. The conductor checks that six seats answered, names the crux, sets the cheapest test and gives a verdict. Its reply opens with one plain sentence saying what to do next and the test, then the crux, the scoreline and one line per seat. It writes a record. Records go to the folder the person names, else the folder in `TOUGHCROWD_LEDGER`, else `ledger/`.
6. On the test date and on each prediction date, the conductor checks what happened and updates the record.

## Rules that keep the panel worth having

- **Reviewers stay blind.** A reviewer never sees another reviewer's file or answer. The panel is only worth more than one opinion while its members think differently.
- **The conductor does not read `agents/`.** It passes file paths, so it cannot blend or paraphrase the methods.
- **The pitch carries no view of the conductor's.** A pitch the conductor writes keeps to the person's own claims, and the person sees it before the panel starts.
- **No silent downgrade.** A run without subagents is labelled "not blind" in the reply and `single-context` in the ledger.
- **No panel-wide context file.** Do not add an agent context file, such as `AGENTS.md` or `CLAUDE.md`, that describes the panel. Many agent runners load those files into every subagent, which would show each reviewer the whole design.
- **One method per seat.** A thinking pattern lives in one agent file only. A method that every seat shares makes every seat think alike.
- **A new pattern has to earn its seat.** It gets a seat only if it asks a question that no current seat asks. Otherwise it becomes a method inside an existing agent file.
- **Outcomes are judged late.** Good decisions often look wrong at first, so an idea is not scored on its first few weeks.

## Adding a seat

1. Copy an existing file in `skills/toughcrowd/agents/` and change the role, the process, the score and the `reviewer` value. Leave "Inputs" and "Guidelines" exactly as they are, because every seat shares them.
2. Add the seat and a letter to the table in `SKILL.md`.
3. Add the seat name to `reviewer` in `assets/review.schema.json`.
4. Add the letter to `scores` in `assets/ledger-template.md`.

## Check that it works

[`tests/smoke/`](tests/smoke/) holds a made-up pitch with a flaw planted in it, the checks a good run passes, and a small script that runs those checks on the record. Use it to confirm that the panel works in your agent. A run takes about five minutes. The same script checks the format of any real record: pass it the pitch with `--pitch`, and it skips the checks that only fit the smoke-test pitch.

[`evals/`](evals/) holds four test cases for the conductor's own rules: triage, a neutral pitch from a voice note, blind dispatch and where the record goes.

## Sources

The first-principles and second-order methods in the agent files were adapted from two BookNote posts:

- [How to use First Principles Thinking to solve any problem](https://x.com/BookNoteApp/status/2132830542512943392)
- [How to use Second-Order Thinking to get ahead of 99% of people](https://x.com/BookNoteApp/status/2133555315786576171)

The agent files restate the methods in their own words. Read the posts for the full explanations and examples.

## Licence

Released under the [MIT licence](LICENSE). You can use, change and share it, including commercially, as long as the copyright notice and the licence text stay with it. It comes with no warranty.
