<?php

use Bogdancondorachi\TableField\TableData;
use Bogdancondorachi\TableField\TableField;
use Kirby\Cms\App;
use Kirby\Cms\Block;
use Kirby\Cms\Language;
use Kirby\Cms\Page;
use Kirby\Content\Field;
use Kirby\Exception\FormValidationException;
use Kirby\Form\Fields;
use PHPUnit\Framework\TestCase;

require_once __DIR__ . '/../../src/classes/Table.php';
require_once __DIR__ . '/../../src/classes/TableData.php';
require_once __DIR__ . '/../../src/classes/TableField.php';

final class ToTableIntegrationTest extends TestCase
{
  private const ROWS = [
    ['Name', 'Description'],
    ['First', 'Details']
  ];

  private array $fieldMethods;

  protected function setUp(): void
  {
    parent::setUp();

    $this->fieldMethods = Field::$methods;
    App::destroy();
    $enableWhoops = App::$enableWhoops;
    App::$enableWhoops = false;

    try {
      new App([
        'roots'        => ['index' => __DIR__],
        'fields'       => ['table' => TableField::class],
        'fieldMethods' => require __DIR__ . '/../../src/extensions/methods.php'
      ]);
    } finally {
      App::$enableWhoops = $enableWhoops;
    }
  }

  protected function tearDown(): void
  {
    Field::$methods = $this->fieldMethods;
    App::destroy();

    parent::tearDown();
  }

  public function testPageFieldRespectsHeaderSetting(): void
  {
    foreach ([true, false] as $headers) {
      $page = $this->page([
        'table' => ['type' => 'table', 'headers' => $headers]
      ]);
      $field = new Field($page, 'table', self::ROWS);

      $this->assertTable($field->toTable(), $headers);
    }
  }

  public function testRowLimitsAreOptionalAndExported(): void
  {
    $unlimited = new TableField();
    self::assertNull($unlimited->minColumns());
    self::assertNull($unlimited->maxColumns());
    self::assertNull($unlimited->minRows());
    self::assertNull($unlimited->maxRows());

    $limited = new TableField(minColumns: 1, maxColumns: 4, minRows: 1, maxRows: 3);
    self::assertSame(1, $limited->props()['minColumns']);
    self::assertSame(4, $limited->props()['maxColumns']);
    self::assertSame(1, $limited->props()['minRows']);
    self::assertSame(3, $limited->props()['maxRows']);
  }

  public function testPaginationLimitIsOptionalAndExported(): void
  {
    self::assertNull((new TableField())->props()['limit']);
    self::assertSame(0, (new TableField(limit: 0))->props()['limit']);
    self::assertSame(2, (new TableField(limit: 2))->props()['limit']);
  }

  public function testNegativePaginationLimitIsRejected(): void
  {
    $field = new TableField(limit: -1);

    $this->expectException(\Kirby\Exception\InvalidArgumentException::class);
    $field->props();
  }

  public function testIndexSupportsBothAxesOrOneAxis(): void
  {
    self::assertTrue((new TableField())->props()['index']);

    foreach ([true, false, 'columns', 'rows'] as $index) {
      self::assertSame($index, (new TableField(index: $index))->props()['index']);
    }
  }

  public function testInvalidIndexOptionIsRejected(): void
  {
    $this->expectException(\Kirby\Exception\InvalidArgumentException::class);
    new TableField(index: 'invalid');
  }

  public function testNumericIndexIsRejected(): void
  {
    $this->expectException(\Kirby\Exception\InvalidArgumentException::class);
    new TableField(index: 1);
  }

  public function testPrependSupportsBothAxesOrOneAxis(): void
  {
    self::assertFalse((new TableField())->props()['prepend']);

    foreach ([true, false, 'columns', 'rows'] as $prepend) {
      $field = new TableField(prepend: $prepend);
      self::assertSame($prepend, $field->props()['prepend']);
    }
  }

  public function testInvalidPrependOptionIsRejected(): void
  {
    $field = new TableField(prepend: 'invalid');

    $this->expectException(\Kirby\Exception\InvalidArgumentException::class);
    $field->props();
  }

  public function testSortableSupportsBothAxesOrOneAxis(): void
  {
    self::assertTrue((new TableField())->props()['sortable']);

    foreach ([true, false, 'columns', 'rows'] as $sortable) {
      $field = new TableField(sortable: $sortable);
      self::assertSame($sortable, $field->props()['sortable']);
    }
  }

  public function testInvalidSortableOptionIsRejected(): void
  {
    $field = new TableField(sortable: 'invalid');

    $this->expectException(\Kirby\Exception\InvalidArgumentException::class);
    $field->props();
  }

  public function testInvalidRowLimitsAreRejected(): void
  {
    $field = new TableField(minRows: 3, maxRows: 2);

    $this->expectException(\Kirby\Exception\InvalidArgumentException::class);
    $field->props();
  }

  public function testInvalidColumnLimitsAreRejected(): void
  {
    $field = new TableField(minColumns: 3, maxColumns: 2);

    $this->expectException(\Kirby\Exception\InvalidArgumentException::class);
    $field->props();
  }

  public function testMinimumsApplyToNonEmptyTableStructure(): void
  {
    $field = new TableField(minColumns: 2, minRows: 2, value: []);
    self::assertSame([], $field->errors());

    $field->fill([[]]);
    self::assertSame([], $field->errors());

    $field->fill([['']]);
    self::assertSame([
      'minColumns' => 'The minimum number of columns is 2.',
      'minRows' => 'The minimum number of rows is 2.'
    ], $field->errors());

    $field->fill([[''], ['', ''], ['', '']]);
    self::assertSame([], $field->errors());

    $headerless = new TableField(headers: false, minColumns: 2, minRows: 2, value: [['', '']]);
    self::assertSame(['minRows' => 'The minimum number of rows is 2.'], $headerless->errors());
    $headerless->fill([['', ''], ['', '']]);
    self::assertSame([], $headerless->errors());

    $required = new TableField(required: true, minColumns: 2, value: []);
    self::assertArrayHasKey('required', $required->errors());
  }

  public function testMaximumsApplyToNonEmptyTableStructure(): void
  {
    $field = new TableField(maxColumns: 1, maxRows: 1, value: []);
    self::assertSame([], $field->errors());

    $field->fill([['Name'], ['First', 'Details'], ['Second']]);
    self::assertSame([
      'maxColumns' => 'The maximum number of columns is 1.',
      'maxRows' => 'The maximum number of rows is 1.'
    ], $field->errors());

    $field->fill([['Name'], ['First']]);
    self::assertSame([], $field->errors());

    $headerless = new TableField(headers: false, maxRows: 1, value: [['First'], ['Second']]);
    self::assertSame(['maxRows' => 'The maximum number of rows is 1.'], $headerless->errors());
    $headerless->fill([['First']]);
    self::assertSame([], $headerless->errors());

    $zero = new TableField(maxColumns: 0, maxRows: 0, value: []);
    self::assertSame([], $zero->errors());
    $zero->fill([['']]);
    self::assertSame(['maxColumns' => 'The maximum number of columns is 0.'], $zero->errors());
  }

  public function testLimitsDoNotBlockUneditableFields(): void
  {
    $disabled = new TableField(disabled: true, minColumns: 2, maxRows: 0, value: [['Name'], ['First']]);
    self::assertSame([], $disabled->errors());

    $fields = new Fields(
      fields: [
        'toggle' => ['type' => 'text'],
        'table' => ['type' => 'table', 'minColumns' => 2, 'maxRows' => 0, 'when' => ['toggle' => 'yes']]
      ],
      model: $this->page([])
    );
    $fields->fill(['toggle' => 'no', 'table' => [['Name'], ['First']]]);
    self::assertSame([], $fields->errors());
    $fields->fill(['toggle' => 'yes']);
    self::assertSame(['maxRows', 'minColumns'], array_keys($fields->errors()['table']['message']));

    $translated = new Fields(
      fields: ['table' => ['type' => 'table', 'translate' => false, 'minColumns' => 2, 'maxRows' => 0]],
      model: $this->page([]),
      language: new Language(['code' => 'de'])
    );
    $translated->fill(['table' => [['Name'], ['First']]]);
    self::assertSame([], $translated->errors());

    $default = new Fields(
      fields: ['table' => ['type' => 'table', 'translate' => false, 'minColumns' => 2, 'maxRows' => 0]],
      model: $this->page([]),
      language: new Language(['code' => 'en', 'default' => true])
    );
    $default->fill(['table' => [['Name'], ['First']]]);
    self::assertSame(['maxRows', 'minColumns'], array_keys($default->errors()['table']['message']));
  }

  public function testMinimumViolationsBlockFormValidation(): void
  {
    $fields = new Fields(
      fields: ['table' => ['type' => 'table', 'minColumns' => 2, 'minRows' => 1]],
      model: $this->page([])
    );
    $fields->fill(['table' => [['Name']]]);

    try {
      $fields->validate();
      self::fail('An incomplete table must not pass form validation.');
    } catch (FormValidationException $exception) {
      self::assertSame([
        'minColumns' => 'The minimum number of columns is 2.',
        'minRows' => 'The minimum number of rows is 1.'
      ], $exception->getDetails()['table']['message']);
    }

    $fields->fill(['table' => [['Name', 'Description'], ['', '']]]);
    $fields->validate();
  }

  public function testMaximumViolationsBlockFormValidation(): void
  {
    $fields = new Fields(
      fields: ['table' => ['type' => 'table', 'maxColumns' => 1, 'maxRows' => 1]],
      model: $this->page([])
    );
    $fields->fill(['table' => [['Name'], ['First', 'Details'], ['Second']]]);

    try {
      $fields->validate();
      self::fail('An oversized table must not pass form validation.');
    } catch (FormValidationException $exception) {
      self::assertSame([
        'maxColumns' => 'The maximum number of columns is 1.',
        'maxRows' => 'The maximum number of rows is 1.'
      ], $exception->getDetails()['table']['message']);
    }

    $fields->fill(['table' => [['Name'], ['First']]]);
    $fields->validate();
  }

  public function testBlockFieldRespectsInlineHeaderSetting(): void
  {
    foreach ([true, false] as $headers) {
      $page = $this->page([
        'body' => [
          'type' => 'blocks',
          'fieldsets' => [
            'table' => [
              'name' => 'Table',
              'fields' => [
                'table' => ['type' => 'table', 'headers' => $headers]
              ]
            ]
          ]
        ]
      ]);
      $block = new Block([
        'type'    => 'table',
        'parent'  => $page,
        'field'   => new Field($page, 'body', null),
        'content' => ['table' => self::ROWS]
      ]);

      $this->assertTable($block->content()->get('table')->toTable($block), $headers);
    }
  }

  public function testBlockFieldFallsBackToBlockBlueprint(): void
  {
    App::instance()->extend([
      'blueprints' => [
        'blocks/table-with-headers' => [
          'fields' => [
            'table' => ['type' => 'table', 'headers' => true]
          ]
        ],
        'blocks/table-without-headers' => [
          'fields' => [
            'table' => ['type' => 'table', 'headers' => false]
          ]
        ]
      ]
    ]);

    $page = $this->page([
      'body' => ['type' => 'blocks', 'fieldsets' => []]
    ]);
    $cases = [
      ['table-with-headers', null, true],
      ['table-without-headers', new Field($page, 'body', null), false],
      ['table-without-blueprint', null, true]
    ];

    foreach ($cases as [$type, $field, $headers]) {
      $block = new Block([
        'type'    => $type,
        'parent'  => $page,
        'field'   => $field,
        'content' => ['table' => self::ROWS]
      ]);

      $this->assertTable($block->content()->get('table')->toTable($block), $headers);
    }
  }

  private function page(array $fields): Page
  {
    return new Page([
      'slug'      => 'example',
      'blueprint' => ['fields' => $fields]
    ]);
  }

  private function assertTable(TableData $table, bool $headers): void
  {
    self::assertSame($headers ? self::ROWS[0] : [], $table->headers());
    self::assertSame($headers ? [self::ROWS[1]] : self::ROWS, $table->rows());
  }
}
