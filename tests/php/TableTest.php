<?php

use Bogdancondorachi\TableField\Table;
use PHPUnit\Framework\TestCase;

require_once __DIR__ . '/../../src/classes/Table.php';

final class TableTest extends TestCase
{
  public function testRowsNormalizesArrayValues(): void
  {
    $value = [
      [' Heading ', null, false, 42, ['nested']],
      'not a row',
      ['first' => "Line one\nLine two\n", 'second' => ' Value ']
    ];

    self::assertSame([
      ['Heading', '', '', '42', ''],
      ["Line one\nLine two", 'Value']
    ], Table::rows($value));
  }

  public function testRowsDecodesYamlAndTrimsBlockScalarNewlines(): void
  {
    $value = <<<'YAML'
-
  - Heading
  - Description
-
  - Item
  - |
    Line one
    Line two
YAML;

    self::assertSame([
      ['Heading', 'Description'],
      ['Item', "Line one\nLine two"]
    ], Table::rows($value));
  }

  public function testRowsReturnsAnEmptyArrayForNonArrayValues(): void
  {
    self::assertSame([], Table::rows(null));
  }
}
