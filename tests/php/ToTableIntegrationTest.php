<?php

use Bogdancondorachi\TableField\TableData;
use Bogdancondorachi\TableField\TableField;
use Kirby\Cms\App;
use Kirby\Cms\Block;
use Kirby\Cms\Page;
use Kirby\Content\Field;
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
