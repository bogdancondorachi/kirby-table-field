<?php

use Bogdancondorachi\TableField\TableData;
use PHPUnit\Framework\TestCase;

require_once __DIR__ . '/../../src/classes/TableData.php';

final class TableDataTest extends TestCase
{
  public function testIsNotEmptyRecognizesHeadersAndZeroValues(): void
  {
    self::assertFalse((new TableData([' '], [['', "\t"]]))->isNotEmpty());
    self::assertTrue((new TableData(['Heading'], []))->isNotEmpty());
    self::assertTrue((new TableData([], [[0]]))->isNotEmpty());
  }

  public function testIterationPreservesHeadersAndRows(): void
  {
    $data = new TableData(['Heading'], [['Value']]);

    self::assertSame([
      'headers' => ['Heading'],
      'rows'    => [['Value']]
    ], iterator_to_array($data));
  }

  public function testArrayAccessCannotModifyTableData(): void
  {
    $data = new TableData(['Heading'], [['Value']]);

    $this->expectException(LogicException::class);
    $data['rows'] = [];
  }
}
