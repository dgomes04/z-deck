' Cria o atalho "Z Deck" na area de trabalho apontando pra esta pasta.
Set fso = CreateObject("Scripting.FileSystemObject")
Set sh = CreateObject("WScript.Shell")
dir = fso.GetParentFolderName(WScript.ScriptFullName)
Set l = sh.CreateShortcut(sh.SpecialFolders("Desktop") & "\Z Deck.lnk")
l.TargetPath = sh.ExpandEnvironmentStrings("%SystemRoot%\System32\wscript.exe")
l.Arguments = """" & dir & "\Abrir Z Deck.vbs"""
l.WorkingDirectory = dir
l.IconLocation = dir & "\build\icon.ico"
l.Description = "Abre o Z Deck"
l.Save
MsgBox "Atalho 'Z Deck' criado na area de trabalho.", 64, "Z Deck"

