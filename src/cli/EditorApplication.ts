import { createBuiltinShapeProviders } from "../builtins/BuiltinShapeProviders";
import { CommandLineParser } from "../commands/CommandLineParser";
import { CommandRegistry } from "../commands/CommandRegistry";
import { EditorSession } from "../commands/EditorSession";
import { CanvasCommand } from "../commands/document/CanvasCommand";
import { InitCommand } from "../commands/document/InitCommand";
import { ReadCommand } from "../commands/document/ReadCommand";
import { SaveCommand } from "../commands/document/SaveCommand";
import { AddToCommand } from "../commands/edit/AddToCommand";
import { BackCommand } from "../commands/edit/BackCommand";
import { CreateCommand } from "../commands/edit/CreateCommand";
import { DeleteCommand } from "../commands/edit/DeleteCommand";
import { FrontCommand } from "../commands/edit/FrontCommand";
import { GroupCommand } from "../commands/edit/GroupCommand";
import { MoveCommand } from "../commands/edit/MoveCommand";
import { ScaleCommand } from "../commands/edit/ScaleCommand";
import { SetCommand } from "../commands/edit/SetCommand";
import { UngroupCommand } from "../commands/edit/UngroupCommand";
import { RedoCommand } from "../commands/history/RedoCommand";
import { UndoCommand } from "../commands/history/UndoCommand";
import { HelpCommand } from "../commands/query/HelpCommand";
import { ShowCommand } from "../commands/query/ShowCommand";
import { TreeCommand } from "../commands/query/TreeCommand";
import { ExitCommand } from "../commands/system/ExitCommand";
import { PluginHost } from "../host/PluginHost";
import { NodeFileSystem } from "../io/NodeFileSystem";
import { SvgReader } from "../io/SvgReader";
import { SvgWriter } from "../io/SvgWriter";
import type { TextFileSystem } from "../io/TextFileSystem";
import { ShapeFactory } from "../model/ShapeFactory";
import { AttributeHandlerRegistry } from "../plugin/AttributeHandlerRegistry";
import { TreeDecoratorRegistry } from "../plugin/TreeDecoratorRegistry";
import { Repl } from "./Repl";

/**
 * Composition root: wires the session, the four extension registries, the
 * plugin host, and the REPL.
 */
export class EditorApplication {
  public readonly session: EditorSession;
  public readonly shapeFactory: ShapeFactory;
  public readonly registry: CommandRegistry;
  public readonly treeDecorators: TreeDecoratorRegistry;
  public readonly attributeHandlers: AttributeHandlerRegistry;
  public readonly pluginHost: PluginHost;
  public readonly parser: CommandLineParser;
  public readonly repl: Repl;

  public constructor(
    out: (line: string) => void,
    fileSystem: TextFileSystem = new NodeFileSystem(),
    errorWriter: (msg: string) => void = out,
  ) {
    this.shapeFactory = new ShapeFactory(createBuiltinShapeProviders());
    this.treeDecorators = new TreeDecoratorRegistry();
    this.attributeHandlers = new AttributeHandlerRegistry();
    const reader = new SvgReader(fileSystem, this.shapeFactory);
    const writer = new SvgWriter(fileSystem);
    this.session = new EditorSession();
    this.registry = new CommandRegistry([
      new InitCommand(),
      new ReadCommand(reader),
      new SaveCommand(writer),
      new CanvasCommand(),
      new CreateCommand(this.shapeFactory),
      new DeleteCommand(),
      new MoveCommand(),
      new ScaleCommand(),
      new SetCommand(this.attributeHandlers),
      new GroupCommand(),
      new UngroupCommand(),
      new AddToCommand(),
      new FrontCommand(),
      new BackCommand(),
      new TreeCommand(this.treeDecorators),
      new ShowCommand(),
      new UndoCommand(),
      new RedoCommand(),
      new ExitCommand(),
    ]);
    this.registry.register(new HelpCommand(this.registry));
    this.pluginHost = new PluginHost(
      this.shapeFactory,
      this.registry,
      this.treeDecorators,
      this.attributeHandlers,
      this.session,
      errorWriter,
    );
    this.parser = new CommandLineParser();
    this.repl = new Repl(this.session, this.registry, this.parser, out);
  }
}
