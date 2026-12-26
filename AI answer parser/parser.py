"""Find the elements in a chat model's answer: a JSON array, else `---` blocks of key lines."""

import json
import re
import sys
from collections.abc import Mapping
from dataclasses import dataclass
from typing import Literal, NamedTuple

# Our own guard against pasted junk, not an Avito limit.
MAX_ANSWER_LENGTH = 100_000

_FENCE_LINE = re.compile(r"^[ \t]*```.*$", re.MULTILINE)
# Only "[{" opens an answer array; a stray "[" in prose is never decoded.
_ARRAY_START = re.compile(r"\[\s*\{")
# A failed decode costs O(len(text)) (JSONDecodeError counts lines), so failures are capped.
_MAX_FAILED_DECODES = 20
_SEPARATOR_LINE = re.compile(r"^[ \t]*-{3,}[ \t]*$", re.MULTILINE)
# Linear: a possessive prefix and a name that neither starts nor ends with a space.
_FIELD_LINE = re.compile(r"^[\s*•-]*+([^:\s](?:[^:]*[^:\s])?)\s*:\s*(.+)$")
# Nine digits at most: int() of a 4300+ digit string raises instead of returning.
_PHOTO_NUMBER = re.compile(r"[№#]?([0-9]{1,9})\.?")
_BOX_NUMBER = re.compile(r"-?[0-9]{1,9}(?:\.[0-9]{1,9})?%?")
_LIST_SEPARATOR = re.compile(r"[,;]")

# How a key's value reads: one line, a comma list, lines up to the next key (a string, or one
# more item of a list: «Вариант 1», «Вариант 2» …), or a listing-only shape.
Kind = Literal["scalar", "list", "multiline", "multiline-item", "photos", "box", "fields"]
_MULTILINE: tuple[Kind, ...] = ("multiline", "multiline-item")
# «Рамка» is a common word: before the first key and inside these sections it stays text.
_BOX_TEXT_KINDS: tuple[Kind | None, ...] = (None, "fields", *_MULTILINE)


class KeyTable(NamedTuple):
    """The fallback format of one kind of answer: key (lowercase) → element key and kind."""

    noun: str  # genitive plural for messages: «объявлений»
    last_field: str  # where text after an unclosed last block ends up
    keys: Mapping[str, tuple[str, Kind]]
    line: re.Pattern[str]


def key_table(noun: str, last_field: str, keys: Mapping[str, tuple[str, Kind]]) -> KeyTable:
    """A multiline-item key takes a number: «Вариант 2»."""
    names = "|".join(
        re.escape(key).replace(r"\ ", r"\s+")
        + (r"(?:\s*[0-9]{1,2})?" if kind == "multiline-item" else "")
        for key, (_, kind) in keys.items()
    )
    # Tolerates Markdown around the key: "- **Название:** …".
    line = re.compile(rf"^[\s>*#_-]*({names})[*_]*\s*:[*_]*\s*(.*)$", re.IGNORECASE)
    return KeyTable(noun, last_field, keys, line)


LISTING_KEYS = key_table(
    "объявлений",
    "описание",
    {
        "партия": ("batch", "scalar"),
        "фото": ("photos", "photos"),
        "рамка": ("box", "box"),
        "название": ("title", "scalar"),
        "категория": ("category", "scalar"),
        "характеристики": ("fields", "fields"),
        "описание": ("description", "multiline"),
    },
)
REPLY_KEYS = key_table(
    "заготовок",
    "последний вариант",
    {
        "партия": ("batch", "scalar"),
        "вопрос": ("question", "scalar"),
        "ключевые слова": ("keywords", "list"),
        "стоп-слова": ("stopWords", "list"),
        "вариант": ("variants", "multiline-item"),
    },
)


class Problem(NamedTuple):
    """An error or a warning; `element` is the 1-based element number, None for the whole answer."""

    element: int | None
    message: str


@dataclass(frozen=True)
class ParsedAnswer:
    source: Literal["json", "fallback"] | None
    elements: list[object]
    errors: list[Problem]
    warnings: list[Problem]


def parse_answer(text: str, table: KeyTable = LISTING_KEYS) -> ParsedAnswer:
    """Take the first JSON array that holds objects; without one, read the `---` blocks."""
    if len(text) > MAX_ANSWER_LENGTH:
        message = f"Ответ слишком длинный: больше {MAX_ANSWER_LENGTH} символов"
        return ParsedAnswer(None, [], [Problem(None, message)], [])
    # Blanking fence lines keeps the line numbers of JSON errors right.
    text = _FENCE_LINE.sub("", text)
    arrays, json_error = _json_arrays(text)
    if arrays:
        warnings = []
        if json_error:
            warnings.append(Problem(None, f"Пропущен повреждённый JSON-фрагмент: {json_error}"))
        if len(arrays) > 1:
            warnings.append(Problem(None, "Ответ содержит больше одного JSON-массива, взят первый"))
        return ParsedAnswer("json", arrays[0], [], warnings)
    elements, errors, warnings = _fallback_blocks(text, table)
    if elements:
        return ParsedAnswer("fallback", elements, errors, warnings)
    message = f"Ответ не содержит ни JSON-массива {table.noun}, ни блоков запасного формата"
    if json_error:
        message += f"; ошибка в JSON: {json_error}"
    return ParsedAnswer(None, [], [Problem(None, message)], [])


def _json_arrays(text: str) -> tuple[list[list[object]], str | None]:
    """Up to two arrays that start with an object, and the error of a broken one before them."""
    decoder = json.JSONDecoder()
    arrays: list[list[object]] = []
    error: str | None = None
    failures = 0
    start = _ARRAY_START.search(text)
    while start and len(arrays) < 2 and failures < _MAX_FAILED_DECODES:
        end = start.start() + 1
        try:
            value, end = decoder.raw_decode(text, start.start())
            # A lone surrogate ("\ud800") decodes fine but cannot be stored or sent back.
            json.dumps(value, ensure_ascii=False).encode()
        except json.JSONDecodeError as exc:
            failures += 1
            if not arrays:
                error = error or f"строка {exc.lineno}, позиция {exc.colno}: {exc.msg}"
        except ValueError as exc:  # after JSONDecodeError, its subclass
            failures += 1
            if not arrays:
                error = error or (
                    "одиночный суррогат \\uD800–\\uDFFF в строке"
                    if isinstance(exc, UnicodeEncodeError)
                    else f"число длиннее {sys.get_int_max_str_digits()} цифр"
                )
        except RecursionError:
            return arrays, "слишком глубокая вложенность"
        else:
            arrays.append(value)
        start = _ARRAY_START.search(text, end)
    return arrays, error


def _fallback_blocks(
    text: str, table: KeyTable
) -> tuple[list[object], list[Problem], list[Problem]]:
    """Blocks between `---` lines with "Ключ: значение" lines; a block without keys is prose."""
    elements: list[object] = []
    errors: list[Problem] = []
    warnings: list[Problem] = []
    fields_key = next((key for key, kind in table.keys.values() if kind == "fields"), None)
    blocks = _SEPARATOR_LINE.split(text)
    for index, block in enumerate(blocks):
        element: dict[str, object] = {}
        fields: dict[str, str] = {}
        texts: list[tuple[str, Kind, list[str]]] = []  # multiline values, in order
        section: str | None = None
        kind: Kind | None = None
        pending_box = ""  # a numeric «Рамка» line before the block's first key
        seen: set[str] = set()
        problems: list[str] = []
        for line in block.splitlines():
            key_match = table.line.match(line)
            # «Вариант 2» → «вариант»; «Вариант 2» and «Вариант2» are the same key.
            name = " ".join(key_match[1].lower().split()).rstrip(" 0123456789") if key_match else ""
            # IGNORECASE matches letters that lower() keeps (U+1C80…): such a line is text.
            if name not in table.keys:
                key_match = None
            # «Рамка» is a common word: outside a block (prose around the answer) and under
            # «Характеристики» or «Описание» it stays text.
            if key_match and table.keys[name][1] == "box" and kind in _BOX_TEXT_KINDS:
                numbers = _box_numbers(key_match[2]) if kind is None else []
                if numbers and all(isinstance(number, float) for number in numbers):
                    pending_box = key_match[2]
                key_match = None
            if key_match:
                section, kind = table.keys[name]
                # A repeated key would silently overwrite the first value.
                seen_key = "".join(key_match[1].lower().split())
                if seen_key in seen:
                    problems.append(f"поле «{key_match[1]}» повторяется: «{line.strip()}»")
                seen.add(seen_key)
                value = key_match[2].strip()
                if kind in _MULTILINE:
                    texts.append((section, kind, [value]))
                elif kind == "fields":
                    field_match = _FIELD_LINE.match(value)
                    if field_match:
                        fields[field_match[1].strip(" *_")] = field_match[2].strip(" *_")
                elif kind == "photos":
                    element[section] = _photo_numbers(value)
                elif kind == "box":
                    if value:  # an empty «Рамка:» line is the same as no line
                        element[section] = _box_numbers(value)
                elif kind == "list":
                    element[section] = _list_items(value)
                else:
                    element[section] = value
                continue
            if kind in _MULTILINE:
                texts[-1][2].append(line.rstrip())
                continue
            if not line.strip() or section is None:
                continue
            field_match = _FIELD_LINE.match(line)
            if kind == "fields" and field_match:
                fields[field_match[1].strip(" *_")] = field_match[2].strip(" *_")
            else:
                problems.append(f"строка вне полей: «{line.strip()}»")
        if section is None:
            continue
        if pending_box and "box" not in element:
            element["box"] = _box_numbers(pending_box)
        items: dict[str, list[str]] = {}
        for key, text_kind, lines in texts:
            value = "\n".join(lines).strip()
            if text_kind == "multiline":
                element[key] = value
            elif value:  # an empty «Вариант 2:» line is the same as no line
                items.setdefault(key, []).append(value)
        element.update(items)
        if fields_key is not None:
            element[fields_key] = fields
        elements.append(element)
        number = len(elements)
        errors.extend(Problem(number, message) for message in problems)
        if index == len(blocks) - 1:
            message = "блок не закрыт строкой ---: текст после него, если был, вошёл в "
            warnings.append(Problem(number, message + table.last_field))
    return elements, errors, warnings


def _list_items(value: str) -> list[object]:
    """Turn "доставк*, «отправ*»" into ["доставк*", "отправ*"]."""
    return [
        item for item in (part.strip(" \t\"'«»") for part in _LIST_SEPARATOR.split(value)) if item
    ]


def _photo_numbers(value: str) -> list[object]:
    """Turn "1, 2, 5" into [1, 2, 5]; a token that is not a number stays a string."""
    return [photo_number(token) for token in re.split(r"[,;\s]+", value) if token]


def _box_numbers(value: str) -> list[object]:
    """Turn "10, 20.5, 30%, 40" into numbers; a token that is not a number stays a string."""
    # Tolerates the JSON-style brackets the error message shows, and "12 %".
    value = re.sub(r"(?<=\d)\s+%", "%", value.strip().removeprefix("[").removesuffix("]"))
    return [
        float(token.rstrip("%")) if _BOX_NUMBER.fullmatch(token) else token
        for token in re.split(r"[,;\s]+", value)
        if token
    ]


def photo_number(token: str) -> int | str:
    """A token "3", "№3" or "3." as 3; anything else (a range, 10+ digits) stays a string."""
    match = _PHOTO_NUMBER.fullmatch(token.strip())
    return int(match[1]) if match else token
