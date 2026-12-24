<?php

namespace Bogdancondorachi\TableField;

use Kirby\Exception\InvalidArgumentException;
use Kirby\Form\Field\InputField;
use Kirby\Form\Mixin;
use Kirby\Reflection\Attributes\Prop;

/**
 * Allows editors to manage a simple table with
 * text headers and writer cells
 */
class TableField extends InputField
{
  use Mixin\Duplicate;
  use Mixin\EmptyState;

  /**
   * Text alignment of all cells
   */
  #[Prop]
  protected string|null $align = null;

  /**
   * Allow exporting the table as CSV
   */
  #[Prop]
  protected bool $export = true;

  /**
   * If `false`, the first row is treated as a regular row
   */
  #[Prop]
  protected bool $headers = true;

  /**
   * Allow importing the table from CSV
   */
  #[Prop]
  protected bool $import = true;

  /**
   * Show indexes for both axes, one axis or neither
   */
  #[Prop(setter: 'setIndex')]
  protected bool|string $index = true;

  /**
   * Number of data rows to display per page
   */
  #[Prop]
  protected int|null $limit = null;

  /**
   * Allowed writer marks in cells
   */
  #[Prop]
  protected array|bool $marks = true;

  /**
   * Upper limit of columns
   */
  #[Prop]
  protected int|null $maxColumns = null;

  /**
   * Upper limit of data rows
   */
  #[Prop]
  protected int|null $maxRows = null;

  /**
   * Lower limit of columns
   */
  #[Prop]
  protected int|null $minColumns = null;

  /**
   * Lower limit of data rows
   */
  #[Prop]
  protected int|null $minRows = null;

  /**
   * Add new items at the start of both axes or one axis
   */
  #[Prop]
  protected bool|string $prepend = false;

  /**
   * Enable sorting for both axes, one axis, or neither
   */
  #[Prop]
  protected bool|string $sortable = true;

  protected array $value = [];

  public function align(): string|null
  {
    return $this->align;
  }

  public function export(): bool
  {
    return $this->export;
  }

  public function fill(mixed $value): static
  {
    return parent::fill(
      value: Table::rows($value)
    );
  }

  public function headers(): bool
  {
    return $this->headers;
  }

  public function import(): bool
  {
    return $this->import;
  }

  public function index(): bool|string
  {
    return $this->index;
  }

  protected function setIndex(mixed $index): void
  {
    if (is_bool($index) === false && in_array($index, ['columns', 'rows'], true) === false) {
      throw new InvalidArgumentException('Index must be a boolean, "columns", or "rows".');
    }

    $this->index = $index;
  }

  public function limit(): int|null
  {
    if ($this->limit !== null && $this->limit < 0) {
      throw new InvalidArgumentException('Limit must be non-negative.');
    }

    return $this->limit;
  }

  public function marks(): array|bool
  {
    return $this->marks;
  }

  public function maxColumns(): int|null
  {
    $this->validateLimits($this->minColumns, $this->maxColumns, 'Column');
    return $this->maxColumns;
  }

  public function maxRows(): int|null
  {
    $this->validateLimits($this->minRows, $this->maxRows, 'Row');
    return $this->maxRows;
  }

  public function minColumns(): int|null
  {
    $this->validateLimits($this->minColumns, $this->maxColumns, 'Column');
    return $this->minColumns;
  }

  public function minRows(): int|null
  {
    $this->validateLimits($this->minRows, $this->maxRows, 'Row');
    return $this->minRows;
  }

  public function prepend(): bool|string
  {
    if (is_string($this->prepend) && in_array($this->prepend, ['columns', 'rows'], true) === false) {
      throw new InvalidArgumentException('Prepend must be a boolean, "columns", or "rows".');
    }

    return $this->prepend;
  }

  public function sortable(): bool|string
  {
    if (is_string($this->sortable) && in_array($this->sortable, ['columns', 'rows'], true) === false) {
      throw new InvalidArgumentException('Sortable must be a boolean, "columns", or "rows".');
    }

    return $this->sortable;
  }

  protected function validations(): array
  {
    return [
      ...parent::validations(),
      'maxColumns' => function (array $rows): void {
        $max = $this->maxColumns();
        if ($max === null || $this->shouldValidateLimits($rows) === false) {
          return;
        }

        if (max(array_map('count', $rows)) > $max) {
          throw new InvalidArgumentException(
            key: 'field.table.validation.maxColumns',
            data: ['max' => $max],
            fallback: 'The maximum number of columns is {max}.'
          );
        }
      },
      'maxRows' => function (array $rows): void {
        $max = $this->maxRows();
        if ($max === null || $this->shouldValidateLimits($rows) === false) {
          return;
        }

        $count = count($rows) - ($this->headers() ? 1 : 0);
        if ($count > $max) {
          throw new InvalidArgumentException(
            key: 'field.table.validation.maxRows',
            data: ['max' => $max],
            fallback: 'The maximum number of rows is {max}.'
          );
        }
      },
      'minColumns' => function (array $rows): void {
        $min = $this->minColumns();
        if ($min === null || $this->shouldValidateLimits($rows) === false) {
          return;
        }

        if (max(array_map('count', $rows)) < $min) {
          throw new InvalidArgumentException(
            key: 'field.table.validation.minColumns',
            data: ['min' => $min],
            fallback: 'The minimum number of columns is {min}.'
          );
        }
      },
      'minRows' => function (array $rows): void {
        $min = $this->minRows();
        if ($min === null || $this->shouldValidateLimits($rows) === false) {
          return;
        }

        $count = count($rows) - ($this->headers() ? 1 : 0);
        if ($count < $min) {
          throw new InvalidArgumentException(
            key: 'field.table.validation.minRows',
            data: ['min' => $min],
            fallback: 'The minimum number of rows is {min}.'
          );
        }
      }
    ];
  }

  private function shouldValidateLimits(array $rows): bool
  {
    return $rows !== [] &&
      max(array_map('count', $rows)) > 0 &&
      $this->isDisabled() === false &&
      $this->isActive() === true &&
      $this->isTranslatable($this->siblings()->language()) === true;
  }

  private function validateLimits(int|null $min, int|null $max, string $unit): void
  {
    if (
      ($min !== null && $min < 0) ||
      ($max !== null && $max < 0) ||
      ($min !== null && $max !== null && $min > $max)
    ) {
      throw new InvalidArgumentException("{$unit} limits must be non-negative and min{$unit}s must not exceed max{$unit}s.");
    }
  }
}
