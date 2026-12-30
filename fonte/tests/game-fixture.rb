module RPG
class EventCommand
def initialize(code, parameters); @code=code; @parameters=parameters; end
end
class Actor
def initialize(shared); @name="Hello hero"; @description="A friendly person"; @character_name="internal_asset"; @nickname=shared; @other=shared; end
end
end
shared="shared data"
File.binwrite(ARGV[0], Marshal.dump([RPG::EventCommand.new(401, ["Hello world!"]),RPG::EventCommand.new(355, ["Internal script"]),RPG::EventCommand.new(102,[["Continue","Go back"],0]), RPG::Actor.new(shared)]))
