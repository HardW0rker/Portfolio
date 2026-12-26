"""Which reply template fits a buyer's question: keywords and stop words, no I/O. Stdlib only.

A keyword or a stop word is a word or a phrase; a trailing `*` makes it a prefix of a word, so
`доставк*` hits «доставку» but not «поставка». There is no morphology beyond that.
"""

import re
from collections.abc import Sequence
from dataclasses import dataclass
from typing import Literal, Protocol

KEYWORD_MAX_LENGTH = 100
EXACT_MIN_LENGTH = 2
PREFIX_MIN_LENGTH = 3
OTHERS_MAX = 10
# Between hits at the same place in the question, the narrower template wins.
SCOPE_RANK = {"listing": 0, "category": 1, "workspace": 2}
# Alone, these hit almost any message; inside a phrase they are fine.
_GENERIC = (
    "а в вам вас вещи вещь во вы где да день дней до добрый за здравствуйте и или как "
    "какая какие какое какой когда можно на надо не нет нужно о очень по подскажите "
    "пожалуйста привет с сколько спасибо так тоже у уже хочу что это еще есть"
)
GENERIC_WORDS = frozenset(_GENERIC.split())

ReasonCode = Literal["stop_word", "keyword", "no_match"]

_NON_WORD = re.compile(r"[\W_]+")


def normalize(text: str) -> str:
    """Lowercase, ё→е, every run of non-word characters → one space, stripped."""
    return _NON_WORD.sub(" ", text.lower().replace("ё", "е")).strip()


def compile_keyword(raw: str) -> tuple[str, bool]:
    """The normalized body and whether a trailing `*` makes it a prefix."""
    text = raw.strip()
    prefix = text.endswith("*")
    return normalize(text.removesuffix("*")), prefix


def keyword_problem(raw: str) -> str | None:
    """Why a keyword or a stop word cannot match sensibly (Russian, lowercase), or None."""
    text = raw.strip()
    if len(text) > KEYWORD_MAX_LENGTH:
        return f"не длиннее {KEYWORD_MAX_LENGTH} символов"
    if "*" in text.removesuffix("*"):
        return "звёздочка — только в конце"
    body, prefix = compile_keyword(text)
    if not body:
        return "нужно слово или фраза"
    if prefix and len(body.rsplit(" ", 1)[-1]) < PREFIX_MIN_LENGTH:
        return f"перед звёздочкой нужно не меньше {PREFIX_MIN_LENGTH} букв"
    if not prefix and len(body) < EXACT_MIN_LENGTH:
        return f"нужно не меньше {EXACT_MIN_LENGTH} букв"
    if not prefix and body in GENERIC_WORDS:
        return "слишком общее слово, пишите его во фразе"
    return None


def position(keyword: str, text: str) -> int | None:
    """Where the keyword starts in `text` (already normalized): a whole word or phrase, or a
    word start for a prefix; None when it does not occur."""
    body, prefix = compile_keyword(keyword)
    if not body:
        return None
    found = f" {text}".find(f" {body}") if prefix else f" {text} ".find(f" {body} ")
    return None if found < 0 else found


def matches(keyword: str, text: str) -> bool:
    return position(keyword, text) is not None


def dedupe(words: Sequence[str]) -> list[str]:
    """The first of the words that match the same way; order kept."""
    unique: dict[tuple[str, bool], str] = {}
    for word in words:
        unique.setdefault(compile_keyword(word), word)
    return list(unique.values())


class Template(Protocol):
    @property
    def scope(self) -> str: ...
    @property
    def keywords(self) -> Sequence[str]: ...
    @property
    def stop_words(self) -> Sequence[str]: ...


@dataclass(frozen=True)
class Hit[T]:
    template: T
    keyword: str  # as typed


@dataclass(frozen=True)
class Match[T]:
    reason_code: ReasonCode
    stop_word: str | None = None  # as typed
    best: Hit[T] | None = None
    others: tuple[Hit[T], ...] = ()


def _first_hit(words: Sequence[str], text: str) -> tuple[int, str] | None:
    """The word that occurs earliest in `text`, with its position."""
    found = [(at, word) for word in words if (at := position(word, text)) is not None]
    return min(found, key=lambda hit: hit[0]) if found else None


def pick[T: Template](question: str, templates: Sequence[T], stop_words: Sequence[str]) -> Match[T]:
    """Workspace stop words first. Then the template whose keyword occurs earliest in the
    question wins (a buyer asks the main thing first); at the same place the narrower scope
    (listing, category, workspace), then the given order. A template's own stop word skips it."""
    text = normalize(question)
    if (stop_hit := _first_hit(stop_words, text)) is not None:
        return Match("stop_word", stop_word=stop_hit[1])
    ranked = []
    for order, template in enumerate(templates):
        if _first_hit(template.stop_words, text) is not None:
            continue
        if (hit := _first_hit(template.keywords, text)) is not None:
            ranked.append(((hit[0], SCOPE_RANK[template.scope], order), Hit(template, hit[1])))
    if not ranked:
        return Match("no_match")
    hits = [hit for _, hit in sorted(ranked, key=lambda pair: pair[0])]
    return Match("keyword", best=hits[0], others=tuple(hits[1 : OTHERS_MAX + 1]))
