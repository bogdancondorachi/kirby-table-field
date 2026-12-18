<?php

namespace Bogdancondorachi\TableField;

use ArrayAccess;
use ArrayIterator;
use IteratorAggregate;
use LogicException;
use Traversable;

final readonly class TableData implements ArrayAccess, IteratorAggregate
{
  public function __construct(
    private array $headers,
    private array $rows
  ) {
  }

  public function headers(): array
  {
    return $this->headers;
  }

  public function rows(): array
  {
    return $this->rows;
  }

  public function isNotEmpty(): bool
  {
    foreach ([$this->headers, ...$this->rows] as $row) {
      foreach ($row as $cell) {
        if (is_scalar($cell) === true && trim((string)$cell) !== '') {
          return true;
        }
      }
    }

    return false;
  }

  public function offsetExists(mixed $offset): bool
  {
    return in_array($offset, ['headers', 'rows'], true);
  }

  public function offsetGet(mixed $offset): mixed
  {
    return match ($offset) {
      'headers' => $this->headers,
      'rows'    => $this->rows,
      default   => null
    };
  }

  public function offsetSet(mixed $offset, mixed $value): void
  {
    throw new LogicException('Table data is read-only.');
  }

  public function offsetUnset(mixed $offset): void
  {
    throw new LogicException('Table data is read-only.');
  }

  public function getIterator(): Traversable
  {
    return new ArrayIterator([
      'headers' => $this->headers,
      'rows'    => $this->rows
    ]);
  }
}
